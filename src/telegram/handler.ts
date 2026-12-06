import { verifyUsdtBep20Tx, verifyUsdtTrc20Tx } from '../bank/crypto_verifier';
import {
  appendTicketMessage,
  claimDailyCheckin,
  createSupportTicket,
  creditVerifiedCryptoDeposit,
  ensureUser,
  evaluateCoupon,
  formatTimeVN,
  formatVnd,
  getOrderItemsDecrypted,
  getProductWithStock,
  getRuntimeConfig,
  getUserRecentOrders,
  listActiveCategories,
  listActiveProductsWithStock,
  parseBotState,
  parsePriceTiers,
  purchaseProductAtomic,
  redeemGiftcodeAtomic,
  resolveEffectiveUnitPrice,
  setBotState,
} from '../db';
import { findCustomMenuButton, findReplyMenuMatch } from '../menu';
import { buildDefaultTemplateMap, renderTemplate, type TemplateMap } from '../templates';
import type { BotMenuAction, Env, ProductWithStock, ShopSettings, UserRow, WaitUntilCtx } from '../types';
import {
  escapeHtml,
  stripHtmlTags,
  TelegramApi,
  type InlineKeyboardMarkup,
  type TelegramMessage,
  type TelegramUpdate,
} from './api';
import { buildReplyMenuMarkup, renderCatalogMessage, renderCategoryList } from './keyboards';

function formatCustomReplyHtml(raw: string): string {
  return escapeHtml(raw)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
}

async function dispatchTextMenuAction(
  action: BotMenuAction,
  tg: TelegramApi,
  env: Env,
  chatId: number,
  user: UserRow,
  settings: ShopSettings,
  templates: TemplateMap
): Promise<void> {
  if (action === 'home') {
    const products = await listActiveProductsWithStock(env.DB);
    const view = renderCatalogMessage(products, settings, templates, user.lang);
    await tg.sendMessage(chatId, view.text, view.replyMarkup);
    return;
  }

  if (action === 'categories') {
    const categories = await listActiveCategories(env.DB);
    if (categories.length > 1) {
      const view = renderCategoryList(categories, settings, user.lang);
      await tg.sendMessage(chatId, view.text, view.replyMarkup);
    } else {
      const products = await listActiveProductsWithStock(env.DB);
      const view = renderCatalogMessage(products, settings, templates, user.lang);
      await tg.sendMessage(chatId, view.text, view.replyMarkup);
    }
    return;
  }

  if (action === 'wallet') {
    const walletText = renderTemplate(templates, 'tpl_wallet', {
      user_id: user.telegram_id,
      full_name: escapeHtml(user.full_name || user.username || 'Khách hàng'),
      pay_code: escapeHtml(user.pay_code),
      balance: formatVnd(user.balance),
      total_deposited: formatVnd(user.total_deposited),
      total_spent: formatVnd(user.total_spent),
    });
    await tg.sendMessage(chatId, walletText, {
      inline_keyboard: [
        [
          { text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' },
          { text: '🎁 Nhập Giftcode', callback_data: 'm:giftcode' },
        ],
        [
          { text: settings.btn_orders, callback_data: 'm:orders' },
          { text: '📩 Gửi phiếu hỗ trợ', callback_data: 'm:ticket' },
        ],
        [{ text: settings.btn_back, callback_data: 'm:home' }],
      ],
    });
    return;
  }

  if (action === 'dep_bank') {
    await sendVietQrScreen(tg, chatId, undefined, user, settings, templates);
    return;
  }

  if (action === 'crypto_bep20' || action === 'crypto_trc20' || action === 'crypto_binance') {
    const net = action === 'crypto_bep20' ? 'bep20' : action === 'crypto_trc20' ? 'trc20' : 'binance';
    const label =
      net === 'bep20'
        ? 'USDT (BEP20 - BSC)'
        : net === 'trc20'
          ? 'USDT (TRC20 - TRON)'
          : 'Binance Pay ID';
    const walletAddr =
      net === 'bep20'
        ? settings.usdt_bep20_address
        : net === 'trc20'
          ? settings.usdt_trc20_address
          : settings.binance_pay_id;
    const body = walletAddr
      ? renderTemplate(templates, 'tpl_crypto_info', {
          network_name: label,
          wallet_address: escapeHtml(walletAddr),
          usdt_rate: formatVnd(settings.usdt_rate),
          pay_code: escapeHtml(user.pay_code),
          admin_url: settings.admin_contact_url,
        })
      : `⚠️ <b>Cổng ${label} hiện đang tạm đóng.</b>\n👉 Vui lòng sử dụng <b>${escapeHtml(
          settings.btn_deposit_vn
        )}</b> hoặc liên hệ Admin: ${escapeHtml(settings.admin_contact_url)}`;

    const rows = [];
    if (walletAddr && (net === 'bep20' || net === 'trc20')) {
      rows.push([{ text: `🔍 Nhập TXID xác nhận tự động (${net.toUpperCase()})`, callback_data: `txid:${net}` }]);
    }
    rows.push([{ text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' }]);
    rows.push([{ text: settings.btn_back, callback_data: 'm:home' }]);
    await tg.sendMessage(chatId, body, { inline_keyboard: rows });
    return;
  }

  if (action === 'orders') {
    const orders = await getUserRecentOrders(env.DB, user.telegram_id, 10);
    const now = Math.floor(Date.now() / 1000);
    if (orders.length === 0) {
      const emptyText = renderTemplate(templates, 'tpl_orders_empty', {
        retention_days: settings.order_retention_days,
      });
      await tg.sendMessage(chatId, emptyText, {
        inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
      });
      return;
    }
    const lines = [
      `📋 <b>ĐƠN HÀNG GẦN ĐÂY (LƯU ${settings.order_retention_days} NGÀY)</b>`,
      '────────────────────',
      '',
    ];
    const rows = [];
    for (const o of orders) {
      const remainHours = Math.max(1, Math.floor((o.expires_at - now) / 3600));
      const remainLabel =
        remainHours >= 24 ? `${Math.floor(remainHours / 24)}d ${remainHours % 24}h` : `${remainHours}h`;
      lines.push(
        `• <code>${o.id}</code> — ${escapeHtml(o.product_name)} (x${o.quantity}) — <b>${formatVnd(
          o.total_price
        )}</b> <i>[xóa sau ${remainLabel}]</i>`
      );
      rows.push([
        {
          text: `📦 ${o.id} | x${o.quantity} | ${formatVnd(o.total_price)}`,
          callback_data: `ord:${o.id}`,
        },
      ]);
    }
    rows.push([{ text: settings.btn_back, callback_data: 'm:home' }]);
    await tg.sendMessage(chatId, lines.join('\n'), { inline_keyboard: rows });
    return;
  }

  if (action === 'giftcode') {
    await setBotState(env.DB, user.telegram_id, { mode: 'await_giftcode' });
    await tg.sendMessage(
      chatId,
      '🎁 <b>NHẬP GIFTCODE NHẬN THƯỞNG</b>\n────────────────────\n👉 Gõ mã Giftcode vào khung chat và gửi để nhận tiền vào ví ngay lập tức:',
      { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:wallet' }]] }
    );
    return;
  }

  if (action === 'ticket') {
    await setBotState(env.DB, user.telegram_id, { mode: 'await_ticket_msg' });
    await tg.sendMessage(
      chatId,
      '🛠 <b>GỬI YÊU CẦU HỖ TRỢ / BẢO HÀNH</b>\n────────────────────\n👉 Vui lòng nhập chi tiết tình trạng tài khoản / lỗi cần Admin kiểm tra và gửi vào chat:',
      { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]] }
    );
    return;
  }

  if (action === 'checkin') {
    if (!settings.checkin_enabled) {
      await tg.sendPlainText(chatId, '⚠️ Điểm danh hiện đang tạm tắt.');
      return;
    }
    const res = await claimDailyCheckin(env.DB, user.telegram_id, settings.checkin_reward);
    const msgText = res.ok
      ? renderTemplate(templates, 'tpl_checkin_ok', {
          reward: formatVnd(settings.checkin_reward),
          new_balance: formatVnd(res.newBalance ?? user.balance),
        })
      : renderTemplate(templates, 'tpl_checkin_done');
    await tg.sendMessage(chatId, msgText, {
      inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
    });
    return;
  }

  if (action === 'lang') {
    const nextLang = user.lang === 'vi' ? 'en' : 'vi';
    await env.DB
      .prepare('UPDATE users SET lang = ?1 WHERE telegram_id = ?2')
      .bind(nextLang, user.telegram_id)
      .run();
    const products = await listActiveProductsWithStock(env.DB);
    const view = renderCatalogMessage(products, settings, templates, nextLang);
    await tg.sendMessage(chatId, view.text, view.replyMarkup);
    return;
  }

  if (action === 'contact_admin') {
    await tg.sendMessage(chatId, `💬 Liên hệ trực tiếp Admin tại đây:`, {
      inline_keyboard: [[{ text: settings.btn_contact_admin, url: settings.admin_contact_url }]],
    });
    return;
  }

  if (action === 'notify_channel') {
    await tg.sendMessage(chatId, `🔔 Theo dõi Kênh Thông báo cập nhật kho hàng:`, {
      inline_keyboard: [[{ text: settings.btn_channel, url: settings.notify_channel_url }]],
    });
    return;
  }
}

async function renderOrReplaceMessage(
  tg: TelegramApi,
  chatId: number,
  sourceMsg: TelegramMessage | undefined,
  text: string,
  replyMarkup: InlineKeyboardMarkup
): Promise<void> {
  if (sourceMsg && sourceMsg.text !== undefined) {
    await tg.editMessageText(chatId, sourceMsg.message_id, text, replyMarkup);
    return;
  }
  if (sourceMsg && sourceMsg.photo !== undefined) {
    await tg.deleteMessage(chatId, sourceMsg.message_id);
  }
  await tg.sendMessage(chatId, text, replyMarkup);
}

function buildVietQrUrl(settings: ShopSettings, payCode: string, amount?: number): string {
  const base = `https://img.vietqr.io/image/${encodeURIComponent(settings.bank_bin)}-${encodeURIComponent(
    settings.bank_account_no
  )}-compact2.png`;
  const params = new URLSearchParams();
  if (amount && amount > 0) {
    params.set('amount', String(amount));
  }
  params.set('addInfo', payCode);
  if (settings.bank_account_name) {
    params.set('accountName', settings.bank_account_name);
  }
  return `${base}?${params.toString()}`;
}

function buildConfirmCheckoutView(
  product: ProductWithStock,
  qty: number,
  user: UserRow,
  settings: ShopSettings,
  templates: TemplateMap,
  couponInfo?: { code: string; discount: number } | null
): { text: string; replyMarkup: InlineKeyboardMarkup } {
  const unitPrice = resolveEffectiveUnitPrice(product.price, product.tier_prices, qty);
  const subtotal = unitPrice * qty;
  const discount = couponInfo?.discount ?? 0;
  const total = Math.max(0, subtotal - discount);
  const enough = user.balance >= total;

  const discountLine = couponInfo
    ? `\n🎟 Giảm giá (<code>${escapeHtml(couponInfo.code)}</code>): <b>-${formatVnd(discount)}</b>`
    : '';

  const balanceStatus = enough
    ? `✅ Số dư sau khi mua: <b>${formatVnd(user.balance - total)}</b>`
    : `⚠️ Còn thiếu: <b>${formatVnd(total - user.balance)}</b>`;

  const text = renderTemplate(templates, 'tpl_confirm_buy', {
    product_name: escapeHtml(product.name),
    quantity: qty,
    unit_price: formatVnd(unitPrice),
    discount_line: discountLine,
    total_price: formatVnd(total),
    balance: formatVnd(user.balance),
    balance_status: balanceStatus,
  });

  const buyCb = couponInfo
    ? `buy:${product.id}:${qty}:${couponInfo.code}`
    : `buy:${product.id}:${qty}`;

  const rows = [];
  if (enough) {
    rows.push([{ text: `✅ Xác nhận mua (${formatVnd(total)})`, callback_data: buyCb }]);
    if (!couponInfo) {
      rows.push([{ text: '🎟 Nhập mã giảm giá', callback_data: `cp:${product.id}:${qty}` }]);
    }
    rows.push([{ text: settings.btn_back, callback_data: `p:${product.id}` }]);
  } else {
    const missing = Math.max(settings.min_deposit, total - user.balance);
    rows.push([{ text: `💰 Nạp ngay ${formatVnd(missing)} (VietQR)`, callback_data: `qr:${missing}` }]);
    if (!couponInfo) {
      rows.push([{ text: '🎟 Nhập mã giảm giá', callback_data: `cp:${product.id}:${qty}` }]);
    }
    rows.push([{ text: settings.btn_back, callback_data: `p:${product.id}` }]);
  }

  return { text, replyMarkup: { inline_keyboard: rows } };
}

async function sendVietQrScreen(
  tg: TelegramApi,
  chatId: number,
  sourceMsg: TelegramMessage | undefined,
  user: UserRow,
  settings: ShopSettings,
  templates: TemplateMap,
  amount?: number
): Promise<void> {
  if (!settings.bank_account_no) {
    await tg.sendPlainText(
      chatId,
      `⚠️ Cổng ngân hàng đang được cập nhật. Vui lòng liên hệ Admin để được hỗ trợ nạp tiền: ${settings.admin_contact_url}`
    );
    return;
  }

  const qrUrl = buildVietQrUrl(settings, user.pay_code, amount);
  const amountLabel = amount
    ? formatVnd(amount)
    : `Tự nhập (Tối thiểu ${formatVnd(settings.min_deposit)})`;

  const caption = renderTemplate(templates, 'tpl_deposit_qr', {
    bank_name: escapeHtml(settings.bank_name),
    bank_account_no: escapeHtml(settings.bank_account_no),
    bank_account_name: escapeHtml(settings.bank_account_name),
    amount_label: amountLabel,
    pay_code: escapeHtml(user.pay_code),
  });

  const markup: InlineKeyboardMarkup = {
    inline_keyboard: [
      [
        { text: '50.000đ', callback_data: 'qr:50000' },
        { text: '100.000đ', callback_data: 'qr:100000' },
        { text: '200.000đ', callback_data: 'qr:200000' },
      ],
      [
        { text: '500.000đ', callback_data: 'qr:500000' },
        { text: '1.000.000đ', callback_data: 'qr:1000000' },
        { text: '✏️ Nhập số khác', callback_data: 'm:dep_custom' },
      ],
      [{ text: settings.btn_wallet, callback_data: 'm:wallet' }],
      [{ text: settings.btn_back, callback_data: 'm:home' }],
    ],
  };

  if (sourceMsg) {
    await tg.deleteMessage(chatId, sourceMsg.message_id);
  }
  const sent = await tg.sendPhoto(chatId, qrUrl, caption, markup);
  if (!sent) {
    await tg.sendMessage(chatId, `${caption}\n\n🔗 <a href="${qrUrl}">Mở mã VietQR</a>`, markup);
  }
}

async function deliverOrderToUser(
  tg: TelegramApi,
  env: Env,
  ctx: WaitUntilCtx,
  chatId: number,
  sourceMsg: TelegramMessage | undefined,
  user: UserRow,
  productId: number,
  quantity: number,
  couponCode: string | null,
  settings: ShopSettings,
  templates: TemplateMap
): Promise<void> {
  const res = await purchaseProductAtomic(env.DB, {
    telegramId: user.telegram_id,
    productId,
    quantity,
    retentionDays: settings.order_retention_days,
    couponCode,
    encryptionKey: env.DATA_ENCRYPTION_KEY,
  });

  if (!res.ok) {
    const buttons =
      res.code === 'INSUFFICIENT_BALANCE'
        ? [
            [{ text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' }],
            [{ text: settings.btn_back, callback_data: `p:${productId}` }],
          ]
        : [
            [{ text: settings.btn_contact_admin, url: settings.admin_contact_url }],
            [{ text: settings.btn_back, callback_data: 'm:home' }],
          ];

    const failText = renderTemplate(templates, 'tpl_order_failed', {
      error_reason: escapeHtml(res.message),
      balance: formatVnd(user.balance),
      admin_url: settings.admin_contact_url,
    });

    await renderOrReplaceMessage(tg, chatId, sourceMsg, failText, { inline_keyboard: buttons });
    return;
  }

  // 1. Update menu to clean Receipt
  const summaryText = renderTemplate(templates, 'tpl_order_receipt', {
    order_id: res.orderId,
    product_name: escapeHtml(res.productName),
    quantity: res.quantity,
    total_price: formatVnd(res.totalPrice),
    new_balance: formatVnd(res.newBalance),
    retention_days: settings.order_retention_days,
    expires_at: formatTimeVN(res.expiresAt),
  });

  await renderOrReplaceMessage(tg, chatId, sourceMsg, summaryText, {
    inline_keyboard: [
      [
        { text: '🛒 Mua tiếp', callback_data: 'm:home' },
        { text: settings.btn_orders, callback_data: 'm:orders' },
      ],
      [{ text: '🛠 Báo lỗi / Bảo hành đơn này', callback_data: `tk:${res.orderId}` }],
    ],
  });

  // 2. Deliver actual credentials + Admin's per-product delivery_guide
  const rawJoined = res.items.join('\n');
  const warrantyText = res.warrantyInfo ? escapeHtml(res.warrantyInfo) : 'Theo quy định sản phẩm';
  const guideText = res.deliveryGuide
    ? escapeHtml(res.deliveryGuide)
    : 'Sao chép thông tin bên dưới để sử dụng.';

  if (res.items.length <= 10 && rawJoined.length <= 3000) {
    const formattedItems = res.items
      .map((line, idx) => `${idx + 1}. <code>${escapeHtml(line)}</code>`)
      .join('\n');

    const deliveryText = renderTemplate(templates, 'tpl_order_delivery', {
      order_id: res.orderId,
      product_name: escapeHtml(res.productName),
      quantity: res.quantity,
      warranty: warrantyText,
      delivery_guide: guideText,
      items: formattedItems,
      retention_days: settings.order_retention_days,
    });

    await tg.sendMessage(chatId, deliveryText);
  } else {
    const fileContent = [
      `=== ${settings.shop_name} ===`,
      `Order ID : ${res.orderId}`,
      `Product  : ${res.productName}`,
      `Quantity : ${res.quantity}`,
      `Total    : ${formatVnd(res.totalPrice)}`,
      `Warranty : ${res.warrantyInfo || '-'}`,
      `Guide    : ${res.deliveryGuide || '-'}`,
      `Expires  : ${formatTimeVN(res.expiresAt)}`,
      '========================================',
      '',
      ...res.items,
    ].join('\n');

    const caption = renderTemplate(templates, 'tpl_order_delivery', {
      order_id: res.orderId,
      product_name: escapeHtml(res.productName),
      quantity: res.quantity,
      warranty: warrantyText,
      delivery_guide: guideText,
      items: `(Đính kèm đầy đủ ${res.quantity} sản phẩm trong file ${res.orderId}.txt)`,
      retention_days: settings.order_retention_days,
    });

    await tg.sendTextDocument(chatId, `${res.orderId}.txt`, fileContent, caption);
  }

  // 3. Notify Admin
  if (settings.admin_telegram_id) {
    ctx.waitUntil(
      tg.sendMessage(
        settings.admin_telegram_id,
        [
          '🔔 <b>ĐƠN HÀNG MỚI</b>',
          `🧾 Mã: <code>${res.orderId}</code>`,
          `👤 Khách: <code>${user.telegram_id}</code> (${user.username ? `@${escapeHtml(user.username)}` : escapeHtml(user.full_name || 'N/A')})`,
          `📦 SP: <b>${escapeHtml(res.productName)}</b> x${res.quantity}`,
          res.couponCode ? `🎟 Mã giảm: <code>${escapeHtml(res.couponCode)}</code> (-${formatVnd(res.discountAmount)})` : '',
          `💰 Thu thực tế: <b>+${formatVnd(res.totalPrice)}</b>`,
        ]
          .filter(Boolean)
          .join('\n')
      )
    );
  }
}

async function processTelegramUpdateCore(
  update: TelegramUpdate,
  tg: TelegramApi,
  settings: ShopSettings,
  templates: TemplateMap,
  env: Env,
  ctx: WaitUntilCtx
): Promise<void> {
  const fromUser = update.message?.from ?? update.callback_query?.from;
  const chatId =
    update.message?.chat?.id ??
    update.callback_query?.message?.chat?.id ??
    update.callback_query?.from?.id;

  if (!fromUser || !chatId) return;

  // Maintenance gate (allows Admin Telegram ID through for testing)
  const isAdminUser =
    settings.admin_telegram_id !== '' && String(fromUser.id) === settings.admin_telegram_id.trim();
  if (settings.maintenance_mode && !isAdminUser) {
    const maintText = stripHtmlTags(
      renderTemplate(templates, 'tpl_maintenance', { admin_url: settings.admin_contact_url })
    );
    if (update.callback_query) {
      await tg.answerCallbackQuery(update.callback_query.id, maintText, true);
    } else {
      await tg.sendPlainText(chatId, maintText);
    }
    return;
  }

  // =========================================================================
  // 1. TEXT MESSAGES (/start, custom qty, deposit amount, coupon, giftcode, TXID, ticket)
  // =========================================================================
  if (update.message && update.message.from) {
    const msg = update.message;
    if (msg.chat.type !== 'private') return;

    const user = await ensureUser(env.DB, msg.from!, settings.pay_prefix);
    if (user.is_banned) {
      const bannedMsg = renderTemplate(templates, 'tpl_user_banned', {
        admin_url: settings.admin_contact_url,
      });
      await tg.sendPlainText(chatId, stripHtmlTags(bannedMsg));
      return;
    }

    const text = (msg.text || '').trim();
    const state = parseBotState(user.bot_state);

    if (text.startsWith('/start') || text.startsWith('/menu')) {
      if (state) await setBotState(env.DB, user.telegram_id, null);

      // Deep-link from Commercial Web Storefront: /start p_<productId>
      const deepMatch = text.match(/^\/start\s+p_(\d+)/i);
      if (deepMatch) {
        const productId = parseInt(deepMatch[1], 10);
        const product = await getProductWithStock(env.DB, productId);
        if (product && product.is_active && product.stock > 0) {
          const maxBuyable = Math.min(product.stock, product.max_qty);
          const presets = [1, 2, 5, 10].filter((n) => n >= product.min_qty && n <= maxBuyable);
          const tiers = parsePriceTiers(product.tier_prices);
          const tierInfo =
            tiers.length > 0
              ? `\n💎 Giá sỉ: ` +
                tiers.map((t) => `từ ${t.minQty} sp = <b>${formatVnd(t.unitPrice)}</b>`).join(' | ')
              : '';
          const detailText = renderTemplate(templates, 'tpl_product_detail', {
            product_name: escapeHtml(product.name),
            price: formatVnd(product.price),
            tier_info: tierInfo,
            stock: product.stock,
            description: product.description ? escapeHtml(product.description) : 'Giao tự động 24/7',
            warranty: product.warranty_info ? escapeHtml(product.warranty_info) : 'Theo chính sách shop',
            balance: formatVnd(user.balance),
          });
          const qtyButtons = presets.map((n) => {
            const uPrice = resolveEffectiveUnitPrice(product.price, product.tier_prices, n);
            return {
              text: `Mua ${n} (${formatVnd(uPrice * n)})`,
              callback_data: `q:${product.id}:${n}`,
            };
          });
          const rows = [];
          for (let i = 0; i < qtyButtons.length; i += 2) {
            rows.push(qtyButtons.slice(i, i + 2));
          }
          rows.push([
            { text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' },
            { text: settings.btn_back, callback_data: 'm:home' },
          ]);
          await tg.sendMessage(chatId, detailText, { inline_keyboard: rows });
          return;
        }
      }

      const replyMenu = buildReplyMenuMarkup(settings);
      if (replyMenu) {
        await tg.sendMessage(
          chatId,
          `✨ <b>${escapeHtml(settings.shop_name)}</b> — Chọn nhanh ở thanh Menu bên dưới hoặc bấm vào sản phẩm:`,
          replyMenu
        );
      }

      const products = await listActiveProductsWithStock(env.DB);
      const view = renderCatalogMessage(products, settings, templates, user.lang);
      await tg.sendMessage(chatId, view.text, view.replyMarkup);
      return;
    }

    // Dynamic Slash Commands from Menu Manager (/wallet, /nap, /donhang, /giftcode, /hotro, custom)
    const cmdMatch = text.match(/^\/([a-z0-9_]+)(?:@\w+)?(?:\s|$)/i);
    if (cmdMatch) {
      const cmdName = cmdMatch[1].toLowerCase();
      const matchedCmd = settings.menu_config.commands.find((c) => c.command === cmdName);
      if (matchedCmd) {
        if (state) await setBotState(env.DB, user.telegram_id, null);
        if (matchedCmd.type === 'reply') {
          await tg.sendMessage(chatId, formatCustomReplyHtml(matchedCmd.value || 'Đang cập nhật nội dung.'), {
            inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
          });
        } else {
          await dispatchTextMenuAction(
            matchedCmd.value as BotMenuAction,
            tg,
            env,
            chatId,
            user,
            settings,
            templates
          );
        }
        return;
      }
    }

    // Persistent Bottom Reply Keyboard Menu Tap
    const replyBtn = findReplyMenuMatch(settings.menu_config, text);
    if (replyBtn) {
      if (state) await setBotState(env.DB, user.telegram_id, null);
      if (replyBtn.type === 'reply') {
        await tg.sendMessage(chatId, formatCustomReplyHtml(replyBtn.value || 'Đang cập nhật nội dung.'), {
          inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
        });
      } else {
        await dispatchTextMenuAction(
          replyBtn.value as BotMenuAction,
          tg,
          env,
          chatId,
          user,
          settings,
          templates
        );
      }
      return;
    }

    // Custom Quantity Input
    if (state?.mode === 'await_custom_qty' && state.productId) {
      const qty = parseInt(text.replace(/\D/g, ''), 10);
      const product = await getProductWithStock(env.DB, state.productId);
      if (!product || !product.is_active) {
        await setBotState(env.DB, user.telegram_id, null);
        const products = await listActiveProductsWithStock(env.DB);
        const view = renderCatalogMessage(products, settings, templates, user.lang);
        await tg.sendMessage(chatId, view.text, view.replyMarkup);
        return;
      }

      const maxBuyable = Math.min(product.max_qty, product.stock);
      if (!qty || qty < product.min_qty || qty > maxBuyable) {
        await tg.sendMessage(
          chatId,
          `⚠️ Số lượng hợp lệ từ <b>${product.min_qty}</b> đến <b>${maxBuyable}</b>. Vui lòng nhập lại:`,
          { inline_keyboard: [[{ text: settings.btn_back, callback_data: `p:${product.id}` }]] }
        );
        return;
      }

      await setBotState(env.DB, user.telegram_id, null);
      const confirmView = buildConfirmCheckoutView(product, qty, user, settings, templates);
      await tg.sendMessage(chatId, confirmView.text, confirmView.replyMarkup);
      return;
    }

    // Coupon Code Input
    if (state?.mode === 'await_coupon_code' && state.productId && state.quantity) {
      const product = await getProductWithStock(env.DB, state.productId);
      if (!product || product.stock < state.quantity) {
        await setBotState(env.DB, user.telegram_id, null);
        await tg.sendMessage(chatId, '❌ Sản phẩm đã thay đổi tồn kho, vui lòng chọn lại.', {
          inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
        });
        return;
      }

      const unitPrice = resolveEffectiveUnitPrice(
        product.price,
        product.tier_prices,
        state.quantity
      );
      const subtotal = unitPrice * state.quantity;
      const evalRes = await evaluateCoupon(env.DB, text, subtotal);

      if (!evalRes.ok) {
        await tg.sendMessage(
          chatId,
          `❌ ${escapeHtml(evalRes.message)}\n👉 Gõ lại mã khác hoặc bấm Quay lại để thanh toán không dùng mã:`,
          {
            inline_keyboard: [
              [
                {
                  text: settings.btn_back,
                  callback_data: `q:${product.id}:${state.quantity}`,
                },
              ],
            ],
          }
        );
        return;
      }

      await setBotState(env.DB, user.telegram_id, null);
      const confirmView = buildConfirmCheckoutView(
        product,
        state.quantity,
        user,
        settings,
        templates,
        { code: evalRes.coupon.code, discount: evalRes.discount }
      );
      await tg.sendMessage(chatId, confirmView.text, confirmView.replyMarkup);
      return;
    }

    // Wallet Giftcode Input
    if (state?.mode === 'await_giftcode') {
      await setBotState(env.DB, user.telegram_id, null);
      const res = await redeemGiftcodeAtomic(env.DB, user.telegram_id, text);
      if (!res.ok) {
        await tg.sendMessage(chatId, `❌ ${escapeHtml(res.message)}`, {
          inline_keyboard: [
            [{ text: '🔄 Nhập mã khác', callback_data: 'm:giftcode' }],
            [{ text: settings.btn_wallet, callback_data: 'm:wallet' }],
          ],
        });
        return;
      }

      const okMsg = renderTemplate(templates, 'tpl_giftcode_ok', {
        code: escapeHtml(res.code),
        reward: formatVnd(res.reward),
        new_balance: formatVnd(res.newBalance),
      });
      await tg.sendMessage(chatId, okMsg, {
        inline_keyboard: [[{ text: '🛒 Mua sắm ngay', callback_data: 'm:home' }]],
      });
      return;
    }

    // Auto On-Chain Crypto TXID Verification
    if (state?.mode === 'await_crypto_txid' && state.cryptoNetwork) {
      const net = state.cryptoNetwork;
      const expectedWallet =
        net === 'bep20' ? settings.usdt_bep20_address : settings.usdt_trc20_address;

      await tg.sendMessage(
        chatId,
        `⏳ <i>Đang kiểm tra giao dịch trên Blockchain (${net.toUpperCase()})...</i>`
      );

      const verifyRes =
        net === 'bep20'
          ? await verifyUsdtBep20Tx(text, expectedWallet)
          : await verifyUsdtTrc20Tx(text, expectedWallet);

      if (!verifyRes.ok) {
        await tg.sendMessage(
          chatId,
          `❌ <b>Xác thực chưa thành công:</b>\n${escapeHtml(verifyRes.reason)}`,
          {
            inline_keyboard: [
              [{ text: '🔄 Gửi lại TXID', callback_data: `txid:${net}` }],
              [{ text: settings.btn_contact_admin, url: settings.admin_contact_url }],
              [{ text: settings.btn_back, callback_data: 'm:home' }],
            ],
          }
        );
        return;
      }

      await setBotState(env.DB, user.telegram_id, null);
      const creditRes = await creditVerifiedCryptoDeposit(env.DB, {
        telegramId: user.telegram_id,
        payCode: user.pay_code,
        network: net,
        txHash: verifyRes.txHash,
        usdtAmount: verifyRes.usdtAmount,
        usdtRate: settings.usdt_rate,
      });

      if (!creditRes.ok) {
        await tg.sendMessage(chatId, `⚠️ ${escapeHtml(creditRes.message)}`, {
          inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
        });
        return;
      }

      const okMsg = renderTemplate(templates, 'tpl_deposit_success', {
        amount: `${formatVnd(creditRes.vndAmount)} (${verifyRes.usdtAmount} USDT)`,
        new_balance: formatVnd(creditRes.newBalance),
        tx_id: escapeHtml(creditRes.refId),
      });

      await tg.sendMessage(chatId, okMsg, {
        inline_keyboard: [[{ text: '🛒 Mở danh mục mua hàng', callback_data: 'm:home' }]],
      });

      if (settings.admin_telegram_id) {
        ctx.waitUntil(
          tg.sendMessage(
            settings.admin_telegram_id,
            `💎 <b>NẠP AUTO USDT (${net.toUpperCase()})</b>\n👤 User: <code>${user.telegram_id}</code>\n💵 Nhận: <b>${verifyRes.usdtAmount} USDT</b> (+${formatVnd(creditRes.vndAmount)})\n🧾 TXID: <code>${escapeHtml(verifyRes.txHash)}</code>`
          )
        );
      }
      return;
    }

    // Support / Warranty Ticket Submission (First message starts live chat thread)
    if (state?.mode === 'await_ticket_msg') {
      if (text.length < 2) {
        await tg.sendMessage(chatId, '⚠️ Vui lòng nhập nội dung chi tiết vấn đề bạn cần hỗ trợ:');
        return;
      }
      await setBotState(env.DB, user.telegram_id, null);
      const ticketId = await createSupportTicket(env.DB, user.telegram_id, text, state.orderId, 'customer');

      const ackText = renderTemplate(templates, 'tpl_ticket_received', {
        ticket_id: ticketId,
        admin_url: settings.admin_contact_url,
      });
      await tg.sendPlainText(chatId, stripHtmlTags(ackText), {
        inline_keyboard: [
          [{ text: '💬 Nhắn thêm cho Admin', callback_data: `tkreply:${ticketId}` }],
          [{ text: settings.btn_back, callback_data: 'm:home' }],
        ],
      });

      if (settings.admin_telegram_id) {
        ctx.waitUntil(
          tg.sendMessage(
            settings.admin_telegram_id,
            [
              `📩 <b>HỘI THOẠI HỖ TRỢ / BẢO HÀNH MỚI (#${ticketId})</b>`,
              `👤 Khách: <code>${user.telegram_id}</code> (${user.username ? `@${escapeHtml(user.username)}` : escapeHtml(user.full_name || 'N/A')})`,
              state.orderId ? `🧾 Đơn hàng: <code>${escapeHtml(state.orderId)}</code>` : '',
              `💬 Tin nhắn: ${escapeHtml(text)}`,
              '👉 <i>Mở Web Admin -> Hỗ trợ & Bảo hành để chat trực tiếp với khách!</i>',
            ]
              .filter(Boolean)
              .join('\n')
          )
        );
      }
      return;
    }

    // 2-Way Live Chat Follow-Up Reply from Customer
    if (state?.mode === 'await_ticket_reply' && state.ticketId) {
      if (text.length < 1) return;
      const ticketId = state.ticketId;
      await setBotState(env.DB, user.telegram_id, null);
      await appendTicketMessage(env.DB, ticketId, 'customer', text);

      await tg.sendMessage(
        chatId,
        `✅ <b>Đã gửi tin nhắn tới Admin (#${ticketId})</b>\nAdmin sẽ phản hồi lại bạn ngay trong khung chat này.`,
        {
          inline_keyboard: [
            [{ text: '💬 Nhắn thêm', callback_data: `tkreply:${ticketId}` }],
            [{ text: settings.btn_back, callback_data: 'm:home' }],
          ],
        }
      );

      if (settings.admin_telegram_id) {
        ctx.waitUntil(
          tg.sendMessage(
            settings.admin_telegram_id,
            [
              `💬 <b>TIN NHẮN MỚI TỪ KHÁCH (#${ticketId})</b>`,
              `👤 Khách: <code>${user.telegram_id}</code> (${user.username ? `@${escapeHtml(user.username)}` : escapeHtml(user.full_name || 'N/A')})`,
              `📝 Nội dung: ${escapeHtml(text)}`,
            ].join('\n')
          )
        );
      }
      return;
    }

    // Custom Deposit Amount
    if (state?.mode === 'await_custom_deposit') {
      const amount = parseInt(text.replace(/\D/g, ''), 10);
      if (!amount || amount < settings.min_deposit || amount > 500_000_000) {
        await tg.sendMessage(
          chatId,
          `⚠️ Vui lòng nhập số tiền tối thiểu từ <b>${formatVnd(settings.min_deposit)}</b>:`,
          { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:dep_bank' }]] }
        );
        return;
      }
      await setBotState(env.DB, user.telegram_id, null);
      await sendVietQrScreen(tg, chatId, undefined, user, settings, templates, amount);
      return;
    }

    const products = await listActiveProductsWithStock(env.DB);
    const view = renderCatalogMessage(products, settings, templates, user.lang);
    await tg.sendMessage(chatId, view.text, view.replyMarkup);
    return;
  }

  // =========================================================================
  // 2. INLINE KEYBOARD CALLBACKS
  // =========================================================================
  if (update.callback_query) {
    const cb = update.callback_query;
    const data = cb.data || '';
    const msg = cb.message;

    const user = await ensureUser(env.DB, cb.from, settings.pay_prefix);
    if (user.is_banned) {
      const bannedMsg = renderTemplate(templates, 'tpl_user_banned', {
        admin_url: settings.admin_contact_url,
      });
      await tg.answerCallbackQuery(cb.id, stripHtmlTags(bannedMsg), true);
      return;
    }

    const isStateEnteringAction =
      data.startsWith('qcustom:') ||
      data.startsWith('cp:') ||
      data.startsWith('txid:') ||
      data.startsWith('tk:') ||
      data.startsWith('tkreply:') ||
      data === 'm:dep_custom' ||
      data === 'm:giftcode' ||
      data === 'm:ticket';

    if (user.bot_state && !isStateEnteringAction) {
      await setBotState(env.DB, user.telegram_id, null);
    }

    if (data.startsWith('cm:')) {
      const btnId = data.slice(3);
      const customBtn = findCustomMenuButton(settings.menu_config, btnId);
      await tg.answerCallbackQuery(cb.id);
      if (!customBtn) {
        const products = await listActiveProductsWithStock(env.DB);
        const view = renderCatalogMessage(products, settings, templates, user.lang);
        await renderOrReplaceMessage(tg, chatId, msg, view.text, view.replyMarkup);
        return;
      }
      const replyHtml = formatCustomReplyHtml(customBtn.value || 'Nội dung đang được cập nhật.');
      await renderOrReplaceMessage(tg, chatId, msg, replyHtml, {
        inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
      });
      return;
    }

    if (data === 'm:home') {
      await tg.answerCallbackQuery(cb.id);
      const products = await listActiveProductsWithStock(env.DB);
      const view = renderCatalogMessage(products, settings, templates, user.lang);
      await renderOrReplaceMessage(tg, chatId, msg, view.text, view.replyMarkup);
      return;
    }

    if (data === 'm:back_cats') {
      const categories = await listActiveCategories(env.DB);
      if (categories.length > 1) {
        await tg.answerCallbackQuery(cb.id);
        const view = renderCategoryList(categories, settings, user.lang);
        await renderOrReplaceMessage(tg, chatId, msg, view.text, view.replyMarkup);
      } else {
        await tg.answerCallbackQuery(cb.id, '🔄 Đã cập nhật kho hàng realtime!');
        const products = await listActiveProductsWithStock(env.DB);
        const view = renderCatalogMessage(products, settings, templates, user.lang);
        await renderOrReplaceMessage(tg, chatId, msg, view.text, view.replyMarkup);
      }
      return;
    }

    if (data.startsWith('cat:')) {
      const catId = parseInt(data.slice(4), 10);
      await tg.answerCallbackQuery(cb.id);
      const categories = await listActiveCategories(env.DB);
      const cat = categories.find((c) => c.id === catId);
      const products = await listActiveProductsWithStock(env.DB, catId);
      const view = renderCatalogMessage(products, settings, templates, user.lang, cat?.name);
      await renderOrReplaceMessage(tg, chatId, msg, view.text, view.replyMarkup);
      return;
    }

    // Product Detail + Wholesale Tiers
    if (data.startsWith('p:')) {
      const productId = parseInt(data.slice(2), 10);
      const product = await getProductWithStock(env.DB, productId);
      if (!product || !product.is_active) {
        await tg.answerCallbackQuery(cb.id, '❌ Sản phẩm không còn mở bán!', true);
        return;
      }
      if (product.stock <= 0) {
        const outMsg = renderTemplate(templates, 'tpl_out_of_stock', {
          product_name: product.name,
          admin_url: settings.admin_contact_url,
        });
        await tg.answerCallbackQuery(cb.id, stripHtmlTags(outMsg), true);
        return;
      }

      await tg.answerCallbackQuery(cb.id);
      const maxBuyable = Math.min(product.stock, product.max_qty);
      const presets = [1, 2, 5, 10].filter((n) => n >= product.min_qty && n <= maxBuyable);
      const tiers = parsePriceTiers(product.tier_prices);
      const tierInfo =
        tiers.length > 0
          ? `\n💎 Giá sỉ: ` +
            tiers.map((t) => `từ ${t.minQty} sp = <b>${formatVnd(t.unitPrice)}</b>`).join(' | ')
          : '';

      const detailText = renderTemplate(templates, 'tpl_product_detail', {
        product_name: escapeHtml(product.name),
        price: formatVnd(product.price),
        tier_info: tierInfo,
        stock: product.stock,
        description: product.description ? escapeHtml(product.description) : 'Giao tự động 24/7',
        warranty: product.warranty_info ? escapeHtml(product.warranty_info) : 'Theo chính sách shop',
        balance: formatVnd(user.balance),
      });

      const qtyButtons = presets.map((n) => {
        const uPrice = resolveEffectiveUnitPrice(product.price, product.tier_prices, n);
        return {
          text: `Mua ${n} (${formatVnd(uPrice * n)})`,
          callback_data: `q:${product.id}:${n}`,
        };
      });

      const rows = [];
      for (let i = 0; i < qtyButtons.length; i += 2) {
        rows.push(qtyButtons.slice(i, i + 2));
      }
      if (maxBuyable > 1) {
        rows.push([{ text: '✏️ Nhập số lượng tùy ý', callback_data: `qcustom:${product.id}` }]);
      }
      rows.push([
        { text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' },
        { text: settings.btn_back, callback_data: 'm:home' },
      ]);

      await renderOrReplaceMessage(tg, chatId, msg, detailText, { inline_keyboard: rows });
      return;
    }

    if (data.startsWith('qcustom:')) {
      const productId = parseInt(data.slice(8), 10);
      const product = await getProductWithStock(env.DB, productId);
      if (!product || product.stock <= 0) {
        await tg.answerCallbackQuery(cb.id, '❌ Sản phẩm vừa hết hàng!', true);
        return;
      }
      await setBotState(env.DB, user.telegram_id, { mode: 'await_custom_qty', productId });
      await tg.answerCallbackQuery(cb.id);
      await renderOrReplaceMessage(
        tg,
        chatId,
        msg,
        `✏️ <b>NHẬP SỐ LƯỢNG CẦN MUA</b>\n────────────────────\n📦 <b>${escapeHtml(
          product.name
        )}</b>\n📊 Tối đa: <b>${Math.min(product.stock, product.max_qty)}</b>\n\n👉 Gõ số lượng vào ô chat và gửi:`,
        { inline_keyboard: [[{ text: settings.btn_back, callback_data: `p:${product.id}` }]] }
      );
      return;
    }

    if (data.startsWith('q:')) {
      const parts = data.split(':');
      const productId = parseInt(parts[1], 10);
      const qty = parseInt(parts[2], 10);
      const product = await getProductWithStock(env.DB, productId);
      if (!product || product.stock < qty) {
        await tg.answerCallbackQuery(cb.id, '❌ Tồn kho không đủ số lượng!', true);
        return;
      }
      await tg.answerCallbackQuery(cb.id);
      const confirmView = buildConfirmCheckoutView(product, qty, user, settings, templates);
      await renderOrReplaceMessage(tg, chatId, msg, confirmView.text, confirmView.replyMarkup);
      return;
    }

    // Enter Discount Coupon Code
    if (data.startsWith('cp:')) {
      const parts = data.split(':');
      const productId = parseInt(parts[1], 10);
      const quantity = parseInt(parts[2], 10);
      await setBotState(env.DB, user.telegram_id, {
        mode: 'await_coupon_code',
        productId,
        quantity,
      });
      await tg.answerCallbackQuery(cb.id);
      await renderOrReplaceMessage(
        tg,
        chatId,
        msg,
        '🎟 <b>NHẬP MÃ GIẢM GIÁ</b>\n────────────────────\n👉 Gõ mã giảm giá của bạn vào ô chat và gửi:',
        {
          inline_keyboard: [
            [{ text: settings.btn_back, callback_data: `q:${productId}:${quantity}` }],
          ],
        }
      );
      return;
    }

    // Execute Atomic Buy (with optional coupon)
    if (data.startsWith('buy:')) {
      const parts = data.split(':');
      const productId = parseInt(parts[1], 10);
      const qty = parseInt(parts[2], 10);
      const couponCode = parts[3] || null;
      await tg.answerCallbackQuery(cb.id, '⚡ Đang xuất kho...');
      await deliverOrderToUser(
        tg,
        env,
        ctx,
        chatId,
        msg,
        user,
        productId,
        qty,
        couponCode,
        settings,
        templates
      );
      return;
    }

    // Wallet + Giftcode + Support Ticket
    if (data === 'm:wallet') {
      await tg.answerCallbackQuery(cb.id);
      const walletText = renderTemplate(templates, 'tpl_wallet', {
        user_id: user.telegram_id,
        full_name: escapeHtml(user.full_name || user.username || 'Khách hàng'),
        pay_code: escapeHtml(user.pay_code),
        balance: formatVnd(user.balance),
        total_deposited: formatVnd(user.total_deposited),
        total_spent: formatVnd(user.total_spent),
      });

      await renderOrReplaceMessage(tg, chatId, msg, walletText, {
        inline_keyboard: [
          [
            { text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' },
            { text: '🎁 Nhập Giftcode', callback_data: 'm:giftcode' },
          ],
          [
            { text: settings.btn_orders, callback_data: 'm:orders' },
            { text: '📩 Gửi phiếu hỗ trợ', callback_data: 'm:ticket' },
          ],
          [{ text: settings.btn_back, callback_data: 'm:home' }],
        ],
      });
      return;
    }

    if (data === 'm:giftcode') {
      await setBotState(env.DB, user.telegram_id, { mode: 'await_giftcode' });
      await tg.answerCallbackQuery(cb.id);
      await renderOrReplaceMessage(
        tg,
        chatId,
        msg,
        '🎁 <b>NHẬP GIFTCODE NHẬN THƯỞNG</b>\n────────────────────\n👉 Gõ mã Giftcode vào khung chat và gửi để nhận tiền vào ví ngay lập tức:',
        { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:wallet' }]] }
      );
      return;
    }

    if (data.startsWith('tkreply:')) {
      const ticketId = parseInt(data.slice(8), 10);
      await setBotState(env.DB, user.telegram_id, { mode: 'await_ticket_reply', ticketId });
      await tg.answerCallbackQuery(cb.id);
      await tg.sendMessage(
        chatId,
        `💬 <b>TRẢ LỜI PHIÊN HỖ TRỢ #${ticketId}</b>\n────────────────────\n👉 Gõ tin nhắn của bạn vào khung chat và gửi, Admin sẽ nhận được ngay lập tức:`,
        { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]] }
      );
      return;
    }

    if (data === 'm:ticket' || data.startsWith('tk:')) {
      const orderId = data.startsWith('tk:') ? data.slice(3) : undefined;
      await setBotState(env.DB, user.telegram_id, { mode: 'await_ticket_msg', orderId });
      await tg.answerCallbackQuery(cb.id);
      await renderOrReplaceMessage(
        tg,
        chatId,
        msg,
        [
          '🛠 <b>GỬI YÊU CẦU HỖ TRỢ / BẢO HÀNH</b>',
          orderId ? `🧾 Đơn hàng liên quan: <code>${escapeHtml(orderId)}</code>` : '',
          '────────────────────',
          '👉 Vui lòng nhập chi tiết tình trạng tài khoản / lỗi cần Admin kiểm tra và gửi vào chat:',
        ]
          .filter(Boolean)
          .join('\n'),
        { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]] }
      );
      return;
    }

    if (data === 'm:dep_bank') {
      await tg.answerCallbackQuery(cb.id, '🏦 Đang tạo mã VietQR...');
      await sendVietQrScreen(tg, chatId, msg, user, settings, templates);
      return;
    }

    if (data.startsWith('qr:')) {
      const amount = parseInt(data.slice(3), 10);
      await tg.answerCallbackQuery(cb.id, `🏦 QR ${formatVnd(amount)}...`);
      await sendVietQrScreen(tg, chatId, msg, user, settings, templates, amount);
      return;
    }

    if (data === 'm:dep_custom') {
      await setBotState(env.DB, user.telegram_id, { mode: 'await_custom_deposit' });
      await tg.answerCallbackQuery(cb.id);
      await renderOrReplaceMessage(
        tg,
        chatId,
        msg,
        `✏️ <b>NHẬP SỐ TIỀN CẦN NẠP (VNĐ)</b>\n────────────────────\nTối thiểu: <b>${formatVnd(
          settings.min_deposit
        )}</b>\n👉 Gõ số tiền (chỉ nhập số, VD: <code>150000</code>) và gửi:`,
        { inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:dep_bank' }]] }
      );
      return;
    }

    // Crypto Info + Auto On-Chain TXID Check Button
    if (data.startsWith('m:crypto:')) {
      const net = data.slice(9);
      await tg.answerCallbackQuery(cb.id);
      const label =
        net === 'bep20'
          ? 'USDT (BEP20 - BSC)'
          : net === 'trc20'
            ? 'USDT (TRC20 - TRON)'
            : 'Binance Pay ID';
      const walletAddr =
        net === 'bep20'
          ? settings.usdt_bep20_address
          : net === 'trc20'
            ? settings.usdt_trc20_address
            : settings.binance_pay_id;

      const body = walletAddr
        ? renderTemplate(templates, 'tpl_crypto_info', {
            network_name: label,
            wallet_address: escapeHtml(walletAddr),
            usdt_rate: formatVnd(settings.usdt_rate),
            pay_code: escapeHtml(user.pay_code),
            admin_url: settings.admin_contact_url,
          })
        : `⚠️ <b>Cổng ${label} hiện đang tạm đóng.</b>\n👉 Vui lòng sử dụng <b>${escapeHtml(
            settings.btn_deposit_vn
          )}</b> hoặc liên hệ Admin: ${escapeHtml(settings.admin_contact_url)}`;

      const rows = [];
      if (walletAddr && (net === 'bep20' || net === 'trc20')) {
        rows.push([
          {
            text: `🔍 Nhập TXID xác nhận tự động (${net.toUpperCase()})`,
            callback_data: `txid:${net}`,
          },
        ]);
      }
      rows.push([{ text: settings.btn_deposit_vn, callback_data: 'm:dep_bank' }]);
      rows.push([{ text: settings.btn_contact_admin, url: settings.admin_contact_url }]);
      rows.push([{ text: settings.btn_back, callback_data: 'm:home' }]);

      await renderOrReplaceMessage(tg, chatId, msg, body, { inline_keyboard: rows });
      return;
    }

    if (data === 'txid:bep20' || data === 'txid:trc20') {
      const net = data.slice(5) as 'bep20' | 'trc20';
      await setBotState(env.DB, user.telegram_id, {
        mode: 'await_crypto_txid',
        cryptoNetwork: net,
      });
      await tg.answerCallbackQuery(cb.id);
      await renderOrReplaceMessage(
        tg,
        chatId,
        msg,
        `🔍 <b>XÁC THỰC NẠP USDT (${net.toUpperCase()}) TỰ ĐỘNG</b>\n────────────────────\n👉 Dán mã <b>TXID (Transaction Hash)</b> giao dịch chuyển USDT của bạn vào khung chat và gửi.\n⚡ Hệ thống sẽ quét trực tiếp trên Blockchain và cộng VNĐ vào ví trong vài giây!`,
        { inline_keyboard: [[{ text: settings.btn_back, callback_data: `m:crypto:${net}` }]] }
      );
      return;
    }

    if (data === 'm:orders') {
      await tg.answerCallbackQuery(cb.id);
      const orders = await getUserRecentOrders(env.DB, user.telegram_id, 10);
      const now = Math.floor(Date.now() / 1000);

      if (orders.length === 0) {
        const emptyText = renderTemplate(templates, 'tpl_orders_empty', {
          retention_days: settings.order_retention_days,
        });
        await renderOrReplaceMessage(tg, chatId, msg, emptyText, {
          inline_keyboard: [[{ text: settings.btn_back, callback_data: 'm:home' }]],
        });
        return;
      }

      const lines = [
        `📋 <b>ĐƠN HÀNG GẦN ĐÂY (LƯU ${settings.order_retention_days} NGÀY)</b>`,
        '────────────────────',
        '',
      ];

      const rows = [];
      for (const o of orders) {
        const remainHours = Math.max(1, Math.floor((o.expires_at - now) / 3600));
        const remainLabel =
          remainHours >= 24 ? `${Math.floor(remainHours / 24)}d ${remainHours % 24}h` : `${remainHours}h`;
        lines.push(
          `• <code>${o.id}</code> — ${escapeHtml(o.product_name)} (x${o.quantity}) — <b>${formatVnd(
            o.total_price
          )}</b> <i>[xóa sau ${remainLabel}]</i>`
        );
        rows.push([
          {
            text: `📦 ${o.id} | x${o.quantity} | ${formatVnd(o.total_price)}`,
            callback_data: `ord:${o.id}`,
          },
        ]);
      }
      rows.push([{ text: settings.btn_back, callback_data: 'm:home' }]);

      await renderOrReplaceMessage(tg, chatId, msg, lines.join('\n'), { inline_keyboard: rows });
      return;
    }

    if (data.startsWith('ord:')) {
      const orderId = data.slice(4);
      const detail = await getOrderItemsDecrypted(
        env.DB,
        orderId,
        user.telegram_id,
        env.DATA_ENCRYPTION_KEY
      );
      if (!detail) {
        await tg.answerCallbackQuery(cb.id, '❌ Đơn hàng đã quá thời hạn lưu trữ!', true);
        return;
      }
      await tg.answerCallbackQuery(cb.id);
      const { order, items } = detail;
      const preview = items
        .slice(0, 15)
        .map((line, i) => `${i + 1}. <code>${escapeHtml(line)}</code>`)
        .join('\n');
      const moreNote =
        items.length > 15 ? `\n<i>... và ${items.length - 15} dòng khác (bấm Tải file .txt)</i>` : '';

      const text = [
        `🧾 <b>CHI TIẾT ĐƠN #${order.id}</b>`,
        '────────────────────',
        `📦 Sản phẩm: <b>${escapeHtml(order.product_name)}</b>`,
        `🔢 Số lượng: <b>${order.quantity}</b> — Tổng: <b>${formatVnd(order.total_price)}</b>`,
        `⏳ Tự xóa lúc: <b>${formatTimeVN(order.expires_at)}</b>`,
        '────────────────────',
        preview + moreNote,
      ].join('\n');

      await renderOrReplaceMessage(tg, chatId, msg, text, {
        inline_keyboard: [
          [
            { text: '📥 Tải file .txt', callback_data: `orddl:${order.id}` },
            { text: '🛠 Báo lỗi / Bảo hành', callback_data: `tk:${order.id}` },
          ],
          [{ text: settings.btn_back, callback_data: 'm:orders' }],
        ],
      });
      return;
    }

    if (data.startsWith('orddl:')) {
      const orderId = data.slice(6);
      const detail = await getOrderItemsDecrypted(
        env.DB,
        orderId,
        user.telegram_id,
        env.DATA_ENCRYPTION_KEY
      );
      if (!detail) {
        await tg.answerCallbackQuery(cb.id, '❌ Đơn hàng đã hết hạn lưu trữ!', true);
        return;
      }
      await tg.answerCallbackQuery(cb.id, '📥 Đang gửi file .txt...');
      await tg.sendTextDocument(
        chatId,
        `${detail.order.id}.txt`,
        detail.items.join('\n'),
        `📦 Đơn hàng ${detail.order.id} (${detail.order.quantity} sản phẩm)`
      );
      return;
    }

    if (data === 'a:checkin') {
      if (!settings.checkin_enabled) {
        await tg.answerCallbackQuery(cb.id, '⚠️ Điểm danh hiện đang tạm tắt.', true);
        return;
      }
      const res = await claimDailyCheckin(env.DB, user.telegram_id, settings.checkin_reward);
      const msgText = res.ok
        ? renderTemplate(templates, 'tpl_checkin_ok', {
            reward: formatVnd(settings.checkin_reward),
            new_balance: formatVnd(res.newBalance ?? user.balance),
          })
        : renderTemplate(templates, 'tpl_checkin_done');
      await tg.answerCallbackQuery(cb.id, stripHtmlTags(msgText), true);
      return;
    }

    if (data === 'm:lang') {
      const nextLang = user.lang === 'vi' ? 'en' : 'vi';
      await env.DB
        .prepare('UPDATE users SET lang = ?1 WHERE telegram_id = ?2')
        .bind(nextLang, user.telegram_id)
        .run();
      await tg.answerCallbackQuery(
        cb.id,
        nextLang === 'en' ? '🌐 Switched to English' : '🌐 Đã chuyển sang Tiếng Việt'
      );
      const products = await listActiveProductsWithStock(env.DB);
      const view = renderCatalogMessage(products, settings, templates, nextLang);
      await renderOrReplaceMessage(tg, chatId, msg, view.text, view.replyMarkup);
      return;
    }

    await tg.answerCallbackQuery(cb.id);
  }
}

/**
 * Global Fail-Safe Entry for Telegram Updates.
 * Guarantees plain-text customer notification instructing them to contact Admin if ANY error occurs.
 */
export async function handleTelegramUpdate(
  update: TelegramUpdate,
  env: Env,
  ctx: WaitUntilCtx
): Promise<void> {
  const chatId =
    update.message?.chat?.id ??
    update.callback_query?.message?.chat?.id ??
    update.callback_query?.from?.id;

  let botToken = env.TELEGRAM_BOT_TOKEN || '';
  let adminUrl = 'https://t.me/admin';
  let adminTgId = env.ADMIN_TELEGRAM_ID || '';
  let templates = buildDefaultTemplateMap();

  try {
    const runtime = await getRuntimeConfig(env.DB, env);
    botToken = runtime.settings.telegram_bot_token;
    adminUrl = runtime.settings.admin_contact_url;
    adminTgId = runtime.settings.admin_telegram_id;
    templates = runtime.templates;

    if (!botToken) {
      console.error('Missing telegram_bot_token in Admin Settings and Env');
      return;
    }

    const tg = new TelegramApi(botToken);
    await processTelegramUpdateCore(update, tg, runtime.settings, templates, env, ctx);
  } catch (err) {
    const errCode = `ERR-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const errDetail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error(`[FAIL-SAFE ${errCode}]`, errDetail);

    if (botToken && chatId) {
      const tg = new TelegramApi(botToken);

      if (update.callback_query?.id) {
        await tg.answerCallbackQuery(update.callback_query.id);
      }

      const fallbackText = stripHtmlTags(
        renderTemplate(templates, 'tpl_system_error', {
          admin_url: adminUrl,
          error_code: errCode,
        })
      );

      await tg.sendPlainText(chatId, fallbackText);

      if (adminTgId) {
        ctx.waitUntil(
          tg.sendPlainText(
            adminTgId,
            `🚨 CẢNH BÁO LỖI HỆ THỐNG [${errCode}]\nKhách hàng ID: ${chatId}\nChi tiết lỗi: ${errDetail}`
          )
        );
      }
    }
  }
}
