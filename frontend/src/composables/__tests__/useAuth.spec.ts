import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { clearCredentials, login } from '@/api/authApi'
import { useAuth } from '../useAuth'

// API 通信はモックに差し替え、useAuth のロジックだけを検証する
vi.mock('@/api/authApi', () => ({
  login: vi.fn(),
  clearCredentials: vi.fn(),
}))

const input = { username: 'demo', password: 'demo-password' }

describe('useAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('最初はログインしておらず、エラーもない', () => {
    const { isLoggedIn, isLoggingIn, loginError } = useAuth()

    expect(isLoggedIn.value).toBe(false)
    expect(isLoggingIn.value).toBe(false)
    expect(loginError.value).toBeNull()
  })

  describe('login', () => {
    it('ID・パスワードが正しければログイン済みになり、true を返す', async () => {
      vi.mocked(login).mockResolvedValue(true)
      const { isLoggedIn, loginError, login: doLogin } = useAuth()

      await expect(doLogin(input)).resolves.toBe(true)

      expect(login).toHaveBeenCalledWith(input)
      expect(isLoggedIn.value).toBe(true)
      expect(loginError.value).toBeNull()
    })

    it('ID・パスワードが違えばログインせず、エラーメッセージを入れて false を返す', async () => {
      vi.mocked(login).mockResolvedValue(false)
      const { isLoggedIn, loginError, login: doLogin } = useAuth()

      await expect(doLogin(input)).resolves.toBe(false)

      expect(isLoggedIn.value).toBe(false)
      expect(loginError.value).toBe('ユーザー名またはパスワードが違います')
    })

    it('通信に失敗したら、エラーメッセージを入れて false を返す', async () => {
      vi.mocked(login).mockRejectedValue(new Error('network error'))
      const { isLoggedIn, loginError, login: doLogin } = useAuth()

      await expect(doLogin(input)).resolves.toBe(false)

      expect(isLoggedIn.value).toBe(false)
      expect(loginError.value).toBe('ログインに失敗しました')
    })

    it('確かめている間だけ isLoggingIn が true になる', async () => {
      let resolveLogin: (value: boolean) => void = () => {}
      vi.mocked(login).mockReturnValue(
        new Promise<boolean>((resolve) => {
          resolveLogin = resolve
        }),
      )
      const { isLoggingIn, login: doLogin } = useAuth()

      const promise = doLogin(input)
      expect(isLoggingIn.value).toBe(true)

      resolveLogin(true)
      await promise
      expect(isLoggingIn.value).toBe(false)
    })

    it('失敗のあとに成功すると、エラーメッセージが消える', async () => {
      vi.mocked(login).mockResolvedValueOnce(false).mockResolvedValueOnce(true)
      const { loginError, login: doLogin } = useAuth()

      await doLogin(input)
      await doLogin(input)

      expect(loginError.value).toBeNull()
    })
  })

  it('logout すると、認証情報を捨ててログインしていない状態に戻る', async () => {
    vi.mocked(login).mockResolvedValue(true)
    const { isLoggedIn, loginError, login: doLogin, logout } = useAuth()
    await doLogin(input)

    logout()

    expect(clearCredentials).toHaveBeenCalledTimes(1)
    expect(isLoggedIn.value).toBe(false)
    expect(loginError.value).toBeNull()
  })

  it('handleUnauthorized を呼ぶと、認証情報を捨て、ログインし直すよう伝える', async () => {
    vi.mocked(login).mockResolvedValue(true)
    const { isLoggedIn, loginError, login: doLogin, handleUnauthorized } = useAuth()
    await doLogin(input)

    handleUnauthorized()

    expect(clearCredentials).toHaveBeenCalledTimes(1)
    expect(isLoggedIn.value).toBe(false)
    expect(loginError.value).toBe('ログインが必要です。もう一度ログインしてください')
  })
})
