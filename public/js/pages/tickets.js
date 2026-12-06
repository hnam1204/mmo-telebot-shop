import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { state, STATUS_LABELS } from '../core/state.js';
import { closeModal, confirmDialog, openModal, toast } from '../core/ui.js';
import { copyChip, esc, fmtAgo, fmtDate, vnd } from '../core/utils.js';

const QUICK_REPLIES = [
  'Chào bạn, shop đã nhận được yêu cầu và đang kiểm tra ngay nhé.',
  'Shop đã gửi đổi sản phẩm bảo hành mới cho bạn rồi ạ, bạn kiểm tra giúp shop nhé!',
  'Bạn mô tả rõ hơn lỗi gặp phải để shop xử lý nhanh cho bạn nhé.',
  'Cảm ơn bạn đã ủng hộ shop!',
];

let chatPollTimer = null;
let selectedTicketId = null;
let activeFilter = 'all';
let activeSearch = '';

function stopChatPoll() {
  if (chatPollTimer) {
    clearInterval(chatPollTimer);
    chatPollTimer = null;
  }
}

function getInitials(ticket) {
  const name = (ticket.full_name || ticket.username || String(ticket.telegram_id)).trim();
  return name.slice(0, 2).toUpperCase();
}

function getDisplayName(ticket) {
  if (ticket.full_name) return ticket.full_name;
  if (ticket.username) return `@${ticket.username}`;
  return `Khách ${ticket.telegram_id}`;
}

function fmtShortTime(sec) {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mi} · ${dd}/${mm}`;
}

function buildThreadListHtml(tickets) {
  if (tickets.length === 0) {
    return `
      <div class="empty-state" style="padding:36px 14px">
        ${icon('support')}
        <p>Chưa có hội thoại nào.</p>
      </div>
    `;
  }

  return tickets
    .map((t) => {
      const st = STATUS_LABELS[t.status] || { label: t.status, cls: 'badge-warn' };
      const isSelected = t.id === selectedTicketId;
      const previewPrefix = t.last_sender === 'admin' ? 'Bạn: ' : '';
      const previewText = `${previewPrefix}${t.last_message || t.message || ''}`;
      return `
        <button type="button" class="chat-thread-item ${isSelected ? 'active' : ''}" data-open-thread="${t.id}">
          <div class="chat-avatar">
            ${esc(getInitials(t))}
            ${t.status === 'open' ? '<span class="chat-unread-dot" title="Khách đang chờ trả lời"></span>' : ''}
          </div>
          <div class="chat-thread-body">
            <div class="chat-thread-top">
              <span class="chat-thread-name">${esc(getDisplayName(t))}</span>
              <span class="chat-thread-time">${fmtAgo(t.last_at || t.created_at)}</span>
            </div>
            <div class="chat-thread-preview">${esc(previewText)}</div>
            <div class="chat-thread-tags">
              <span class="badge ${st.cls}" style="padding:2px 7px;font-size:11.5px">${esc(st.label)}</span>
              ${t.order_id ? `<span class="chat-mini-tag">Đơn ${esc(t.order_id)}</span>` : ''}
            </div>
          </div>
        </button>
      `;
    })
    .join('');
}

function buildMessagesHtml(messages) {
  if (!messages || messages.length === 0) {
    return '<div class="chat-empty-pane"><p>Chưa có tin nhắn nào trong cuộc trò chuyện này.</p></div>';
  }
  return messages
    .map((m) => {
      if (m.sender === 'system') {
        return `<div class="chat-system-pill">${icon('shield-check')} ${esc(m.body)} · ${fmtShortTime(
          m.created_at
        )}</div>`;
      }
      const isAdmin = m.sender === 'admin';
      return `
        <div class="chat-msg-row ${isAdmin ? 'from-admin' : 'from-customer'}">
          <div class="chat-msg-bubble">${esc(m.body)}</div>
          <span class="chat-msg-meta">
            ${isAdmin ? `<span style="color:var(--accent-bright);display:inline-flex">${icon('checks')}</span> Đã gửi qua Telegram · ` : ''}
            ${fmtShortTime(m.created_at)}
          </span>
        </div>
      `;
    })
    .join('');
}

export async function renderTickets(main) {
  stopChatPoll();

  let tickets = [];
  let activeThreadData = null;
  let lastInboxSig = '';
  let lastMsgSig = '';

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('support')} Hộp thư Hỗ trợ &amp; Bảo hành</h2>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-new-chat">
          ${icon('chat-new')} Nhắn tin mới cho khách
        </button>
      </div>
    </div>

    <div class="chat-shell stagger-item">
      <aside class="chat-sidebar">
        <div class="chat-sidebar-top">
          <div class="search-box">
            ${icon('search')}
            <input type="text" id="chat-search" placeholder="Tìm khách, ID hoặc mã đơn..." value="${esc(activeSearch)}" />
          </div>
          <div class="chat-filter-pills" id="chat-filter-pills">
            <button type="button" class="chat-pill ${activeFilter === 'all' ? 'active' : ''}" data-cfilter="all">Tất cả</button>
            <button type="button" class="chat-pill ${activeFilter === 'open' ? 'active' : ''}" data-cfilter="open">Chờ trả lời</button>
            <button type="button" class="chat-pill ${activeFilter === 'replied' ? 'active' : ''}" data-cfilter="replied">Đã trả lời</button>
            <button type="button" class="chat-pill ${activeFilter === 'closed' ? 'active' : ''}" data-cfilter="closed">Đã đóng</button>
          </div>
        </div>
        <div class="chat-thread-list" id="chat-thread-list"></div>
      </aside>

      <section class="chat-main" id="chat-main-pane">
        <div class="chat-empty-pane">
          ${icon('support')}
          <h3 style="color:var(--text-primary);font-size:19px">Chọn một cuộc trò chuyện</h3>
          <p style="max-width:360px;font-size:14.5px">
            Tin nhắn khách gửi hỗ trợ hoặc báo lỗi bảo hành trên Bot Telegram sẽ hiển thị trực tiếp tại đây để bạn trò chuyện 2 chiều.
          </p>
        </div>
      </section>
    </div>
  `;

  const threadListEl = document.getElementById('chat-thread-list');
  const mainPaneEl = document.getElementById('chat-main-pane');

  function bindThreadClicks() {
    threadListEl.querySelectorAll('[data-open-thread]').forEach((btn) => {
      btn.onclick = () => {
        selectedTicketId = Number(btn.dataset.openThread);
        lastMsgSig = '';
        threadListEl.querySelectorAll('.chat-thread-item').forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.openThread) === selectedTicketId);
        });
        loadConversation(selectedTicketId, true);
      };
    });
  }

  function scrollMessagesToBottom() {
    const stream = document.getElementById('chat-msg-stream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }

  function renderActiveConversation(data, forceFullRender = false) {
    const t = data.ticket;
    const order = data.order;
    const msgs = data.messages || [];
    const st = STATUS_LABELS[t.status] || { label: t.status, cls: 'badge-warn' };

    const msgSig = `${t.id}:${t.status}:${msgs.length}:${msgs[msgs.length - 1]?.id || 0}`;
    const existingStream = document.getElementById('chat-msg-stream');

    // Incremental update only: keeps Admin's typed draft untouched while polling!
    if (!forceFullRender && existingStream && existingStream.dataset.tid === String(t.id)) {
      if (msgSig === lastMsgSig) return;
      lastMsgSig = msgSig;
      const nearBottom =
        existingStream.scrollHeight - existingStream.scrollTop - existingStream.clientHeight < 90;
      existingStream.innerHTML = buildMessagesHtml(msgs);
      if (nearBottom) scrollMessagesToBottom();
      return;
    }

    lastMsgSig = msgSig;
    const isClosed = t.status === 'closed';

    mainPaneEl.innerHTML = `
      <div class="chat-header">
        <div class="chat-header-user">
          <div class="chat-avatar">${esc(getInitials(t))}</div>
          <div>
            <div class="chat-header-title">
              <span>${esc(getDisplayName(t))}</span>
              <span class="badge ${st.cls}" style="font-size:12.5px">${esc(st.label)}</span>
              <span style="font-size:13.5px;color:var(--text-muted);font-weight:500">Phiếu #${t.id}</span>
            </div>
            <div class="chat-header-sub">
              <span>ID: ${copyChip(String(t.telegram_id))}</span>
              ${t.username ? `<span>@${esc(t.username)}</span>` : ''}
              <span class="tabular">Số dư ví: <strong style="color:var(--accent-bright)">${vnd(t.balance)}</strong></span>
            </div>
          </div>
        </div>
        <div class="btn-row">
          ${
            t.order_id
              ? `<button type="button" class="btn btn-primary btn-sm" id="btn-chat-warranty">${icon('shield-plus')} Đổi bảo hành</button>`
              : ''
          }
          ${
            isClosed
              ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-chat-reopen">${icon('reset')} Mở lại</button>`
              : `<button type="button" class="btn btn-danger btn-sm" id="btn-chat-close">${icon('check-circle')} Đóng phiên</button>`
          }
        </div>
      </div>

      ${
        t.order_id
          ? `<div class="chat-order-banner">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="color:var(--accent-bright);display:inline-flex">${icon('orders')}</span>
                <span>Đơn hàng liên quan: ${copyChip(t.order_id)}</span>
                ${
                  order
                    ? `<strong>${esc(order.product_name)} (x${order.quantity})</strong> &middot; <span class="tabular">${vnd(
                        order.total_price
                      )}</span> &middot; <span style="color:var(--text-muted)">${fmtDate(order.created_at)}</span>`
                    : '<span style="color:var(--text-muted)">(Đơn hàng đã quá hạn lưu 7 ngày)</span>'
                }
              </div>
            </div>`
          : ''
      }

      <div class="chat-messages" id="chat-msg-stream" data-tid="${t.id}">
        ${buildMessagesHtml(msgs)}
      </div>

      <div class="chat-composer">
        <div class="chat-quick-replies">
          ${QUICK_REPLIES.map(
            (text, idx) =>
              `<button type="button" class="chat-quick-btn" data-quick-idx="${idx}">${esc(text)}</button>`
          ).join('')}
        </div>
        <form id="chat-send-form" class="chat-input-row">
          <textarea
            id="chat-compose-input"
            rows="2"
            placeholder="Nhập tin nhắn trả lời khách hàng qua Telegram... (Nhấn Enter để gửi, Shift + Enter xuống dòng)"
          ></textarea>
          <button type="submit" class="btn btn-primary" id="btn-chat-send" style="height:48px">
            ${icon('send')}<span>Gửi</span>
          </button>
        </form>
      </div>
    `;

    scrollMessagesToBottom();

    const inputEl = document.getElementById('chat-compose-input');
    const sendBtn = document.getElementById('btn-chat-send');

    async function submitMessage() {
      const body = inputEl.value.trim();
      if (!body) return;
      sendBtn.disabled = true;
      try {
        const res = await api(`/tickets/${t.id}/messages`, {
          method: 'POST',
          body: JSON.stringify({ body }),
        });
        inputEl.value = '';
        activeThreadData.messages.push(res.message);
        activeThreadData.ticket.status = 'replied';
        renderActiveConversation(activeThreadData, true);
        await loadInbox(false);
        document.getElementById('chat-compose-input')?.focus();
      } catch (err) {
        toast(err.message, true);
      } finally {
        sendBtn.disabled = false;
      }
    }

    document.getElementById('chat-send-form').onsubmit = (e) => {
      e.preventDefault();
      submitMessage();
    };

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitMessage();
      }
    });

    mainPaneEl.querySelectorAll('[data-quick-idx]').forEach((b) => {
      b.onclick = () => {
        inputEl.value = QUICK_REPLIES[Number(b.dataset.quickIdx)];
        inputEl.focus();
      };
    });

    document.getElementById('btn-chat-warranty')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Đổi sản phẩm bảo hành ngay',
        message: `Lấy 1 sản phẩm mới từ kho gửi bảo hành cho đơn ${t.order_id} và ghi nhận vào cuộc trò chuyện này?`,
        confirmLabel: 'Xuất kho & Gửi ngay',
      });
      if (!ok) return;
      try {
        const res = await api(`/tickets/${t.id}/warranty`, { method: 'POST' });
        toast('Đã gửi sản phẩm bảo hành mới cho khách qua Telegram');
        if (res.systemMessage) {
          activeThreadData.messages.push(res.systemMessage);
          renderActiveConversation(activeThreadData, true);
        }
        await loadInbox(false);
      } catch (err) {
        toast(err.message, true);
      }
    });

    document.getElementById('btn-chat-close')?.addEventListener('click', async () => {
      await api(`/tickets/${t.id}/close`, { method: 'POST' });
      toast('Đã đóng phiên hỗ trợ');
      await loadInbox(false);
      await loadConversation(t.id, true);
    });

    document.getElementById('btn-chat-reopen')?.addEventListener('click', async () => {
      await api(`/tickets/${t.id}/reopen`, { method: 'POST' });
      toast('Đã mở lại cuộc trò chuyện');
      await loadInbox(false);
      await loadConversation(t.id, true);
    });
  }

  async function loadConversation(ticketId, forceFull = false) {
    if (!ticketId) return;
    try {
      const data = await api(`/tickets/${ticketId}/messages`);
      if (selectedTicketId !== ticketId) return;
      activeThreadData = data;
      renderActiveConversation(data, forceFull);
    } catch (err) {
      if (forceFull) toast(err.message, true);
    }
  }

  async function loadInbox(autoPick = true) {
    const qs = new URLSearchParams({ status: activeFilter });
    if (activeSearch.trim()) qs.set('q', activeSearch.trim());
    const data = await api(`/tickets?${qs.toString()}`);
    tickets = data.tickets || [];

    if (autoPick && tickets.length > 0 && !tickets.some((t) => t.id === selectedTicketId)) {
      selectedTicketId = tickets[0].id;
    }

    const sig = tickets
      .map((t) => `${t.id}:${t.status}:${t.last_at}:${t.message_count}:${t.id === selectedTicketId ? 1 : 0}`)
      .join('|');

    if (sig !== lastInboxSig) {
      lastInboxSig = sig;
      threadListEl.innerHTML = buildThreadListHtml(tickets);
      bindThreadClicks();
    }

    if (selectedTicketId && autoPick) {
      await loadConversation(selectedTicketId, false);
    }
  }

  function openNewChatModal() {
    openModal(
      `
      <div class="modal-header">
        <h3>${icon('chat-new')} Bắt đầu cuộc trò chuyện mới</h3>
        <button class="icon-btn" id="nc-x" type="button">${icon('close')}</button>
      </div>
      <form id="nc-form">
        <div class="field">
          <label>ID Telegram, Username hoặc Mã nạp của khách hàng</label>
          <input type="text" name="telegram_id" placeholder="Ví dụ: 777888999 hoặc MMO777888999" required />
        </div>
        <div class="field">
          <label>Mã đơn hàng liên quan (không bắt buộc)</label>
          <input type="text" name="order_id" placeholder="Ví dụ: ORD-..." />
        </div>
        <div class="field">
          <label>Tin nhắn đầu tiên gửi tới Telegram khách</label>
          <textarea name="message" placeholder="Nhập lời nhắn hỗ trợ hoặc thông báo bảo hành..." required></textarea>
        </div>
        <div class="btn-row" style="justify-content:flex-end;margin-top:16px">
          <button type="button" class="btn btn-secondary" id="nc-cancel">Hủy</button>
          <button type="submit" class="btn btn-primary">${icon('send')} Gửi ngay</button>
        </div>
      </form>
    `,
      true
    );

    document.getElementById('nc-x').onclick = closeModal;
    document.getElementById('nc-cancel').onclick = closeModal;
    document.getElementById('nc-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api('/tickets', {
          method: 'POST',
          body: JSON.stringify({
            telegram_id: fd.get('telegram_id'),
            order_id: fd.get('order_id'),
            message: fd.get('message'),
          }),
        });
        closeModal();
        toast('Đã gửi tin nhắn và mở cuộc trò chuyện');
        selectedTicketId = res.id;
        activeFilter = 'all';
        lastInboxSig = '';
        lastMsgSig = '';
        await loadInbox(true);
        await loadConversation(res.id, true);
      } catch (err) {
        toast(err.message, true);
      }
    };
  }

  // Filter & Search bindings
  document.getElementById('btn-new-chat').onclick = openNewChatModal;

  document.getElementById('chat-filter-pills').querySelectorAll('[data-cfilter]').forEach((btn) => {
    btn.onclick = () => {
      activeFilter = btn.dataset.cfilter;
      document.getElementById('chat-filter-pills').querySelectorAll('.chat-pill').forEach((p) => {
        p.classList.toggle('active', p.dataset.cfilter === activeFilter);
      });
      lastInboxSig = '';
      loadInbox(true);
    };
  });

  let searchTimer = null;
  document.getElementById('chat-search').addEventListener('input', (e) => {
    activeSearch = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      lastInboxSig = '';
      loadInbox(true);
    }, 220);
  });

  await loadInbox(true);
  if (selectedTicketId) {
    await loadConversation(selectedTicketId, true);
  }

  // Lightweight 5s live chat poll ONLY while Admin is viewing the tickets tab
  chatPollTimer = setInterval(async () => {
    if (state.tab !== 'tickets' || !state.token) {
      stopChatPoll();
      return;
    }
    if (document.hidden) return;
    try {
      await loadInbox(false);
      if (selectedTicketId) {
        await loadConversation(selectedTicketId, false);
      }
    } catch {
      // silent retry
    }
  }, 5000);
}
