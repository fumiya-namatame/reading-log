/** ログインフォームの入力値 */
export interface LoginInput {
  /** ユーザー名 */
  username: string
  /** パスワード（平文。HTTP Basic 認証のヘッダーにして送る） */
  password: string
}
