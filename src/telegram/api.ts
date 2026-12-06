export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
  icon_custom_emoji_id?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export interface ReplyKeyboardButton {
  text: string;
}

export interface ReplyKeyboardMarkup {
  keyboard: ReplyKeyboardButton[][];
  resize_keyboard?: boolean;
  is_persistent?: boolean;
  one_time_keyboard?: boolean;
}

export interface ReplyKeyboardRemove {
  remove_keyboard: true;
}

export type TelegramReplyMarkup = InlineKeyboardMarkup | ReplyKeyboardMarkup | ReplyKeyboardRemove;

export interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string };
  text?: string;
  photo?: unknown[];
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

export class TelegramApi {
  private readonly baseUrl: string;

  constructor(botToken: string) {
    this.baseUrl = `https://api.telegram.org/bot${botToken}`;
  }

  private async rawCall<T = unknown>(
    method: string,
    body: Record<string, unknown>
  ): Promise<{ ok: boolean; result?: T; description?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return (await res.json()) as { ok: boolean; result?: T; description?: string };
    } catch (err) {
      return { ok: false, description: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Guaranteed plain-text delivery (no parse_mode, no entity parsing errors).
   * Used both as automatic fallback if Admin's HTML template has a typo AND when code throws an unexpected error.
   */
  async sendPlainText(
    chatId: number | string,
    plainText: string,
    replyMarkup?: TelegramReplyMarkup
  ): Promise<TelegramMessage | null> {
    const res = await this.rawCall<TelegramMessage>('sendMessage', {
      chat_id: chatId,
      text: plainText,
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    return res.ok ? res.result ?? null : null;
  }

  async sendMessage(
    chatId: number | string,
    text: string,
    replyMarkup?: TelegramReplyMarkup
  ): Promise<TelegramMessage | null> {
    const res = await this.rawCall<TelegramMessage>('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });

    if (res.ok) return res.result ?? null;

    // Automatic fallback to plain text if Admin template has invalid HTML entities or custom_emoji_id rejected
    if (res.description?.includes('parse entities') || res.description?.includes('CUSTOM_EMOJI')) {
      const cleanMarkup =
        replyMarkup && 'inline_keyboard' in replyMarkup
          ? {
              inline_keyboard: replyMarkup.inline_keyboard.map((row) =>
                row.map(({ icon_custom_emoji_id: _drop, ...btn }) => btn)
              ),
            }
          : replyMarkup;
      return this.sendPlainText(chatId, stripHtmlTags(text), cleanMarkup);
    }

    console.error('[TG sendMessage]', res.description);
    return null;
  }

  async editMessageText(
    chatId: number | string,
    messageId: number,
    text: string,
    replyMarkup?: InlineKeyboardMarkup
  ): Promise<boolean> {
    const res = await this.rawCall('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });

    if (res.ok || res.description?.includes('message is not modified')) {
      return true;
    }

    if (res.description?.includes('parse entities') || res.description?.includes('CUSTOM_EMOJI')) {
      const cleanMarkup = replyMarkup
        ? {
            inline_keyboard: replyMarkup.inline_keyboard.map((row) =>
              row.map(({ icon_custom_emoji_id: _drop, ...btn }) => btn)
            ),
          }
        : undefined;
      const retry = await this.rawCall('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: stripHtmlTags(text),
        disable_web_page_preview: true,
        ...(cleanMarkup ? { reply_markup: cleanMarkup } : {}),
      });
      return retry.ok;
    }

    console.error('[TG editMessageText]', res.description);
    return false;
  }

  async deleteMessage(chatId: number | string, messageId: number): Promise<void> {
    await this.rawCall('deleteMessage', { chat_id: chatId, message_id: messageId });
  }

  async sendPhoto(
    chatId: number | string,
    photoUrl: string,
    caption: string,
    replyMarkup?: InlineKeyboardMarkup
  ): Promise<TelegramMessage | null> {
    const res = await this.rawCall<TelegramMessage>('sendPhoto', {
      chat_id: chatId,
      photo: photoUrl,
      caption,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    if (res.ok) return res.result ?? null;

    if (res.description?.includes('parse entities')) {
      const retry = await this.rawCall<TelegramMessage>('sendPhoto', {
        chat_id: chatId,
        photo: photoUrl,
        caption: stripHtmlTags(caption),
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      });
      return retry.ok ? retry.result ?? null : null;
    }
    return null;
  }

  async sendTextDocument(
    chatId: number | string,
    filename: string,
    content: string,
    caption: string
  ): Promise<TelegramMessage | null> {
    try {
      const form = new FormData();
      form.append('chat_id', String(chatId));
      form.append('caption', stripHtmlTags(caption));
      form.append('document', new Blob([content], { type: 'text/plain;charset=utf-8' }), filename);

      const res = await fetch(`${this.baseUrl}/sendDocument`, {
        method: 'POST',
        body: form,
      });
      const data = (await res.json()) as { ok: boolean; result?: TelegramMessage; description?: string };
      return data.ok ? data.result ?? null : null;
    } catch (err) {
      console.error('[TG sendDocument]', err);
      return null;
    }
  }

  async answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
    showAlert = false
  ): Promise<void> {
    await this.rawCall('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text: stripHtmlTags(text).slice(0, 195) } : {}),
      show_alert: showAlert,
    });
  }

  async setWebhook(
    webhookUrl: string,
    secretToken?: string
  ): Promise<{ ok: boolean; description?: string }> {
    return this.rawCall('setWebhook', {
      url: webhookUrl,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: true,
      ...(secretToken ? { secret_token: secretToken } : {}),
    });
  }

  async getWebhookInfo(): Promise<Record<string, unknown>> {
    const res = await this.rawCall<Record<string, unknown>>('getWebhookInfo', {});
    return res as unknown as Record<string, unknown>;
  }

  async setMyCommands(
    commands: Array<{ command: string; description: string }>
  ): Promise<{ ok: boolean; description?: string }> {
    return this.rawCall('setMyCommands', { commands });
  }

  async setChatMenuButton(): Promise<{ ok: boolean; description?: string }> {
    return this.rawCall('setChatMenuButton', {
      menu_button: { type: 'commands' },
    });
  }
}
