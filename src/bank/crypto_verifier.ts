const BSC_USDT_CONTRACT = '0x55d398326f99059ff775485246999027b3197955';
const TRON_USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/**
 * Decodes a TRON Base58Check address (T...) into lowercase 20-byte EVM hex (0x...)
 * to compare accurately against TronGrid event `result.to`.
 */
export function tronBase58ToEvmHex(base58Addr: string): string | null {
  const trimmed = base58Addr.trim();
  if (!trimmed.startsWith('T') || trimmed.length < 30) return null;

  let num = 0n;
  for (let i = 0; i < trimmed.length; i++) {
    const idx = BASE58_ALPHABET.indexOf(trimmed[i]);
    if (idx === -1) return null;
    num = num * 58n + BigInt(idx);
  }

  const hexFull = num.toString(16).padStart(50, '0');
  // TRON payload = 0x41 (1 byte) + 20-byte address + 4-byte checksum = 25 bytes (50 hex chars)
  if (!hexFull.startsWith('41') || hexFull.length !== 50) return null;
  return `0x${hexFull.slice(2, 42).toLowerCase()}`;
}

export type CryptoVerifyResult =
  | {
      ok: true;
      network: 'bep20' | 'trc20';
      txHash: string;
      usdtAmount: number;
    }
  | {
      ok: false;
      reason: string;
    };

async function bscRpcCall<T = unknown>(method: string, params: unknown[]): Promise<T | null> {
  const endpoints = ['https://bsc-dataseed.binance.org/', 'https://bsc-rpc.publicnode.com'];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      const json = (await res.json()) as { result?: T };
      if (json && json.result !== undefined) {
        return json.result;
      }
    } catch {
      // fallback to next RPC
    }
  }
  return null;
}

export async function verifyUsdtBep20Tx(
  rawTxHash: string,
  expectedRecipient: string
): Promise<CryptoVerifyResult> {
  const txHash = rawTxHash.trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(txHash)) {
    return {
      ok: false,
      reason: 'Mã TXID BEP20 không đúng định dạng (cần bắt đầu bằng 0x và dài 66 ký tự).',
    };
  }

  const cleanRecipient = expectedRecipient.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(cleanRecipient)) {
    return { ok: false, reason: 'Địa chỉ ví nhận BEP20 của Shop chưa được cấu hình hợp lệ.' };
  }

  interface BscReceipt {
    status: string;
    blockNumber: string;
    logs: Array<{ address: string; topics: string[]; data: string }>;
  }

  const [receipt, latestBlockHex] = await Promise.all([
    bscRpcCall<BscReceipt | null>('eth_getTransactionReceipt', [txHash]),
    bscRpcCall<string>('eth_blockNumber', []),
  ]);

  if (!receipt) {
    return {
      ok: false,
      reason: 'Chưa tìm thấy giao dịch trên mạng BSC (vui lòng đợi 15 giây sau khi rút rồi thử lại).',
    };
  }

  if (receipt.status !== '0x1') {
    return { ok: false, reason: 'Giao dịch này đã thất bại (reverted) trên Blockchain.' };
  }

  if (latestBlockHex) {
    const confirmations = parseInt(latestBlockHex, 16) - parseInt(receipt.blockNumber, 16);
    if (confirmations < 2) {
      return { ok: false, reason: 'Giao dịch vừa lên chuỗi, vui lòng đợi thêm 10 giây để đủ xác nhận.' };
    }
  }

  const blockInfo = await bscRpcCall<{ timestamp: string }>('eth_getBlockByNumber', [
    receipt.blockNumber,
    false,
  ]);
  if (blockInfo?.timestamp) {
    const blockSec = parseInt(blockInfo.timestamp, 16);
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec - blockSec > 72 * 3600) {
      return { ok: false, reason: 'Giao dịch đã quá cũ (> 72 giờ), không thể nạp tự động.' };
    }
  }

  let matchedRaw = 0n;
  for (const log of receipt.logs || []) {
    if (
      log.address?.toLowerCase() === BSC_USDT_CONTRACT &&
      log.topics?.[0]?.toLowerCase() === ERC20_TRANSFER_TOPIC &&
      log.topics.length >= 3
    ) {
      const toAddr = `0x${log.topics[2].slice(-40).toLowerCase()}`;
      if (toAddr === cleanRecipient) {
        matchedRaw += BigInt(log.data);
      }
    }
  }

  if (matchedRaw <= 0n) {
    return {
      ok: false,
      reason: 'Không tìm thấy lệnh chuyển USDT (BEP20) nào tới đúng địa chỉ ví của Shop trong TXID này.',
    };
  }

  // BSC USDT uses 18 decimals
  const usdtTimes10000 = Number((matchedRaw * 10000n) / 10n ** 18n);
  const usdtAmount = usdtTimes10000 / 10000;

  if (usdtAmount <= 0) {
    return { ok: false, reason: 'Số lượng USDT chuyển quá nhỏ.' };
  }

  return {
    ok: true,
    network: 'bep20',
    txHash,
    usdtAmount,
  };
}

export async function verifyUsdtTrc20Tx(
  rawTxHash: string,
  expectedRecipientBase58: string
): Promise<CryptoVerifyResult> {
  const txHash = rawTxHash.trim().replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(txHash)) {
    return {
      ok: false,
      reason: 'Mã TXID TRC20 không đúng định dạng (cần đủ 64 ký tự hex).',
    };
  }

  const expectedHex = tronBase58ToEvmHex(expectedRecipientBase58);
  if (!expectedHex) {
    return { ok: false, reason: 'Địa chỉ ví nhận TRC20 của Shop chưa được cấu hình hợp lệ.' };
  }

  try {
    const [infoRes, eventsRes] = await Promise.all([
      fetch('https://api.trongrid.io/wallet/gettransactioninfobyid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: txHash }),
      }),
      fetch(`https://api.trongrid.io/v1/transactions/${txHash}/events`),
    ]);

    const info = (await infoRes.json()) as {
      id?: string;
      blockTimeStamp?: number;
      receipt?: { result?: string };
    };
    const eventsJson = (await eventsRes.json()) as {
      success?: boolean;
      data?: Array<{
        contract_address?: string;
        event_name?: string;
        result?: { to?: string; value?: string };
      }>;
    };

    if (!info?.id) {
      return {
        ok: false,
        reason: 'Chưa tìm thấy giao dịch trên mạng TRON (vui lòng đợi 30 giây sau khi chuyển).',
      };
    }

    if (info.receipt?.result !== 'SUCCESS') {
      return { ok: false, reason: 'Giao dịch TRON không thành công (OUT_OF_ENERGY / REVERT).' };
    }

    if (info.blockTimeStamp) {
      const ageSec = Math.floor((Date.now() - info.blockTimeStamp) / 1000);
      if (ageSec > 72 * 3600) {
        return { ok: false, reason: 'Giao dịch đã quá cũ (> 72 giờ), không thể nạp tự động.' };
      }
    }

    let matchedRaw = 0n;
    for (const ev of eventsJson.data || []) {
      if (
        ev.contract_address === TRON_USDT_CONTRACT &&
        ev.event_name === 'Transfer' &&
        ev.result?.to?.toLowerCase() === expectedHex &&
        ev.result?.value
      ) {
        matchedRaw += BigInt(ev.result.value);
      }
    }

    if (matchedRaw <= 0n) {
      return {
        ok: false,
        reason: 'Không tìm thấy lệnh chuyển USDT (TRC20) nào tới đúng địa chỉ ví của Shop trong TXID này.',
      };
    }

    // TRON USDT uses 6 decimals
    const usdtAmount = Number(matchedRaw) / 1_000_000;
    if (usdtAmount <= 0) {
      return { ok: false, reason: 'Số lượng USDT chuyển không hợp lệ.' };
    }

    return {
      ok: true,
      network: 'trc20',
      txHash,
      usdtAmount,
    };
  } catch {
    return {
      ok: false,
      reason: 'Không thể kết nối cổng kiểm tra mạng TRON lúc này. Vui lòng thử lại sau ít giây.',
    };
  }
}
