import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  authFetch,
  clearCredentials,
  login,
  toBasicAuthorization,
  UnauthorizedError,
} from '../authApi'

/** fetch をモックにして、指定したステータスの空の JSON 配列を返すようにする */
function mockFetch(status: number) {
  const fetchMock = vi.fn().mockImplementation(async () => new Response('[]', { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** n 回目（0 から数える）の fetch で送ったヘッダー */
function headersOf(fetchMock: ReturnType<typeof mockFetch>, n = 0): Headers {
  const init: RequestInit | undefined = fetchMock.mock.calls[n]?.[1]
  return new Headers(init?.headers)
}

afterEach(() => {
  // ログイン状態はモジュールの中に残るので、テストごとに消す
  clearCredentials()
  vi.unstubAllGlobals()
})

describe('toBasicAuthorization', () => {
  it('「ユーザー名:パスワード」を Base64 にして、先頭に Basic を付ける', () => {
    // 'demo:demo-password' を Base64 にした値
    expect(toBasicAuthorization('demo', 'demo-password')).toBe('Basic ZGVtbzpkZW1vLXBhc3N3b3Jk')
  })

  it('日本語は UTF-8 のバイト列にしてから Base64 にする', () => {
    // 'ユーザー:パス' を UTF-8 にしてから Base64 にした値
    expect(toBasicAuthorization('ユーザー', 'パス')).toBe('Basic 44Om44O844K244O8OuODkeOCuQ==')
  })
})

describe('login', () => {
  it('入力した ID・パスワードで GET /api/books を呼び、200 なら true を返す', async () => {
    const fetchMock = mockFetch(200)

    await expect(login({ username: 'demo', password: 'demo-password' })).resolves.toBe(true)

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/books')
    expect(headersOf(fetchMock).get('Authorization')).toBe('Basic ZGVtbzpkZW1vLXBhc3N3b3Jk')
    expect(headersOf(fetchMock).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('401 なら false を返す（例外は投げない）', async () => {
    mockFetch(401)

    await expect(login({ username: 'demo', password: 'wrong' })).resolves.toBe(false)
  })

  it('401 以外のエラーなら例外を投げる', async () => {
    mockFetch(500)

    await expect(login({ username: 'demo', password: 'demo-password' })).rejects.toThrow(
      'status: 500',
    )
  })
})

describe('authFetch', () => {
  it('ログイン前は Authorization を付けず、X-Requested-With だけを付ける', async () => {
    const fetchMock = mockFetch(200)

    await authFetch('/api/books')

    expect(headersOf(fetchMock).has('Authorization')).toBe(false)
    expect(headersOf(fetchMock).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('ログインに成功したあとは、その ID・パスワードを Authorization で送る', async () => {
    const fetchMock = mockFetch(200)
    await login({ username: 'demo', password: 'demo-password' })

    await authFetch('/api/books')

    expect(headersOf(fetchMock, 1).get('Authorization')).toBe('Basic ZGVtbzpkZW1vLXBhc3N3b3Jk')
  })

  it('ログインに失敗したときは、その ID・パスワードを覚えない', async () => {
    const fetchMock = mockFetch(401)
    await login({ username: 'demo', password: 'wrong' })

    await expect(authFetch('/api/books')).rejects.toThrow()

    expect(headersOf(fetchMock, 1).has('Authorization')).toBe(false)
  })

  it('clearCredentials のあとは Authorization を送らない', async () => {
    const fetchMock = mockFetch(200)
    await login({ username: 'demo', password: 'demo-password' })
    clearCredentials()

    await authFetch('/api/books')

    expect(headersOf(fetchMock, 1).has('Authorization')).toBe(false)
  })

  it('呼び出し側が渡した method・ヘッダー・本文はそのまま送る', async () => {
    const fetchMock = mockFetch(201)

    await authFetch('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })

    const init: RequestInit | undefined = fetchMock.mock.calls[0]?.[1]
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe('{}')
    expect(headersOf(fetchMock).get('Content-Type')).toBe('application/json')
    expect(headersOf(fetchMock).get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  it('401 が返ると UnauthorizedError を投げる', async () => {
    mockFetch(401)

    await expect(authFetch('/api/books')).rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('401 以外のエラー（404 など）は例外にせず、そのまま Response を返す', async () => {
    mockFetch(404)

    const response = await authFetch('/api/books/x')

    expect(response.status).toBe(404)
  })
})
