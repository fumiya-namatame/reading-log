import type { LoginInput } from '@/types/auth'

/**
 * 認証が必要なのに、ログインしていない（または ID・パスワードが違う）ときに投げる例外。
 * サーバーが 401 を返したときに authFetch が投げる。
 */
export class UnauthorizedError extends Error {
  constructor(message = '認証が必要です（status: 401）') {
    super(message)
    this.name = 'UnauthorizedError'
  }
}

/**
 * 今ログインしているユーザーの Authorization ヘッダーの値（未ログインなら null）。
 *
 * localStorage などには保存せず、メモリにだけ持つ。
 * Basic 認証の値は Base64 にしただけで、パスワードがそのまま取り出せてしまうため。
 * そのかわり、ページを再読み込みするとログインし直しになる。
 */
let authorizationHeader: string | null = null

/**
 * ユーザー名とパスワードから、HTTP Basic 認証の Authorization ヘッダーの値を作る。
 * 「ユーザー名:パスワード」を UTF-8 のバイト列にしてから Base64 にする。
 * btoa は日本語などの 1 バイトに収まらない文字を直接扱えないので、先に TextEncoder でバイト列にする。
 */
export function toBasicAuthorization(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
  return `Basic ${btoa(binary)}`
}

/** 覚えている ID・パスワードを捨てる（ログアウトや、401 が返ったときに使う） */
export function clearCredentials(): void {
  authorizationHeader = null
}

/** 認証まわりのヘッダーを足した Headers を作る */
function withAuthHeaders(init: HeadersInit | undefined, authorization: string | null): Headers {
  const headers = new Headers(init)
  // このヘッダーがあると、Spring Security は 401 に「WWW-Authenticate: Basic」を付けない。
  // 付いていると、ブラウザが自前のログインダイアログを出してしまい、アプリのログイン画面と二重になる
  headers.set('X-Requested-With', 'XMLHttpRequest')
  if (authorization !== null) {
    headers.set('Authorization', authorization)
  }
  return headers
}

/**
 * ログイン中のユーザーの認証情報を付けて fetch する。
 * 401 が返ったときは UnauthorizedError を投げる（呼び出し側でログイン画面に戻せるようにするため）。
 * それ以外のステータスは、そのまま Response を返す（4xx / 5xx のチェックは呼び出し側で行う）。
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(input, {
    ...init,
    headers: withAuthHeaders(init.headers, authorizationHeader),
  })
  if (response.status === 401) {
    throw new UnauthorizedError()
  }
  return response
}

/**
 * ID とパスワードが正しいかをバックエンドに確かめ、正しければ覚えておく（以後の authFetch で送る）。
 *
 * ログイン専用の API はまだないので、ログイン必須の GET /api/books を呼んで確かめる。
 * （セッションでログインする段階 D で、ログイン用の API に置き換える想定）
 *
 * @returns ID・パスワードが正しければ true、違えば（401 なら）false
 * @throws 401 以外のエラーや、通信に失敗したとき
 */
export async function login(input: LoginInput): Promise<boolean> {
  const authorization = toBasicAuthorization(input.username, input.password)
  const response = await fetch('/api/books', {
    headers: withAuthHeaders(undefined, authorization),
  })

  if (response.status === 401) {
    return false
  }
  if (!response.ok) {
    throw new Error(`ログインの確認に失敗しました（status: ${response.status}）`)
  }

  authorizationHeader = authorization
  return true
}
