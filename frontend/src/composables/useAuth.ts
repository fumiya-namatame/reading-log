import { ref } from 'vue'
import type { LoginInput } from '@/types/auth'
import { clearCredentials, login as loginApi } from '@/api/authApi'

/** ログイン状態と、ログイン・ログアウトの操作をまとめた composable */
export function useAuth() {
  /** ログイン済みなら true（false のあいだはログイン画面を出す） */
  const isLoggedIn = ref(false)
  /** ログインの確認をしている間だけ true（ボタンの二度押しを防ぐ） */
  const isLoggingIn = ref(false)
  /** ログイン画面に出すエラーメッセージ */
  const loginError = ref<string | null>(null)

  /**
   * ID とパスワードをバックエンドで確かめ、正しければログイン済みにする。
   * @returns ログインできたかどうか
   */
  async function login(input: LoginInput): Promise<boolean> {
    isLoggingIn.value = true
    try {
      const succeeded = await loginApi(input)
      isLoggedIn.value = succeeded
      loginError.value = succeeded ? null : 'ユーザー名またはパスワードが違います'
      return succeeded
    } catch (error) {
      console.error('ログインに失敗しました', error)
      loginError.value = 'ログインに失敗しました'
      return false
    } finally {
      isLoggingIn.value = false
    }
  }

  /** ログアウトする（覚えている ID・パスワードを捨て、ログイン画面に戻る） */
  function logout(): void {
    clearCredentials()
    isLoggedIn.value = false
    loginError.value = null
  }

  /**
   * ログイン後の API 呼び出しで 401 が返ったときに呼ぶ。
   * 今の ID・パスワードはもう使えないので捨てて、理由を添えてログイン画面に戻る。
   * （バックエンドの再起動でパスワードの設定が変わったときなどに起きる）
   */
  function handleUnauthorized(): void {
    clearCredentials()
    isLoggedIn.value = false
    loginError.value = 'ログインが必要です。もう一度ログインしてください'
  }

  return { isLoggedIn, isLoggingIn, loginError, login, logout, handleUnauthorized }
}
