import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Book } from '@/types/book'
import { createBook, deleteBook, fetchBooks, updateBook } from '@/api/bookApi'
import { clearCredentials, login, UnauthorizedError } from '@/api/authApi'
import App from '../App.vue'
import BookSearch from '@/components/BookSearch.vue'

// API 通信はモックに差し替え、画面の振る舞いだけを検証する
vi.mock('@/api/bookApi', () => ({
  fetchBooks: vi.fn(),
  createBook: vi.fn(),
  deleteBook: vi.fn(),
  updateBook: vi.fn(),
}))

// ログインの確認もモックにする。UnauthorizedError は本物を使う（useBooks が instanceof で見分けるため）
vi.mock('@/api/authApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/authApi')>()),
  login: vi.fn(),
  clearCredentials: vi.fn(),
}))

/** ログイン画面でユーザー名とパスワードを入れて送信する */
async function submitLogin(wrapper: ReturnType<typeof mount<typeof App>>): Promise<void> {
  await wrapper.find('input[name="username"]').setValue('demo')
  await wrapper.find('input[name="password"]').setValue('demo-password')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

/** App を表示して、ログインまで済ませる（一覧の取得は始まっているが、終わっているとは限らない） */
async function mountLoggedIn(): Promise<ReturnType<typeof mount<typeof App>>> {
  const wrapper = mount(App)
  await submitLogin(wrapper)
  return wrapper
}

const existingBooks: Book[] = [
  { id: 'a', title: '羅生門', author: '芥川龍之介', finishedDate: '2026-09-01', review: '' },
]

/** updateBook が返す「更新された本」（既存の本 a を書き換えたもの） */
const updatedBook: Book = { ...existingBooks[0]!, title: '羅生門（改版）' }

/** 入力欄 title の今の値 */
function titleValue(wrapper: ReturnType<typeof mount<typeof App>>): string {
  return (wrapper.find('input[name="title"]').element as HTMLInputElement).value
}

/** createBook が返す「登録された本」 */
const newBook: Book = { id: 'new', title: 'こころ', author: '', finishedDate: '', review: '' }

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchBooks).mockResolvedValue([])
    vi.mocked(createBook).mockResolvedValue({ ...newBook })
    vi.mocked(deleteBook).mockResolvedValue()
    vi.mocked(updateBook).mockResolvedValue({ ...updatedBook })
    vi.mocked(login).mockResolvedValue(true)
    // console.error の出力でテストログが汚れないように抑止する
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('ログイン', () => {
    it('最初はログイン画面を出し、一覧は取得しない', async () => {
      const wrapper = mount(App)
      await flushPromises()

      expect(wrapper.find('input[name="username"]').exists()).toBe(true)
      expect(wrapper.find('input[name="title"]').exists()).toBe(false)
      expect(wrapper.find('.logout').exists()).toBe(false)
      expect(fetchBooks).not.toHaveBeenCalled()
    })

    it('ログインに成功すると、入力したユーザー名とパスワードで確かめ、一覧を取得して表示する', async () => {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone(existingBooks))
      const wrapper = mount(App)

      await submitLogin(wrapper)

      expect(login).toHaveBeenCalledWith({ username: 'demo', password: 'demo-password' })
      expect(fetchBooks).toHaveBeenCalledTimes(1)
      expect(wrapper.find('input[name="username"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('羅生門')
      expect(wrapper.find('.logout').exists()).toBe(true)
    })

    it('ユーザー名かパスワードが違うと、エラーを出してログイン画面のままにする', async () => {
      vi.mocked(login).mockResolvedValue(false)
      const wrapper = mount(App)

      await submitLogin(wrapper)

      expect(wrapper.find('[role="alert"]').text()).toBe('ユーザー名またはパスワードが違います')
      expect(wrapper.find('input[name="username"]').exists()).toBe(true)
      expect(fetchBooks).not.toHaveBeenCalled()
    })

    it('ログインの確認で通信に失敗すると、エラーを出してログイン画面のままにする', async () => {
      vi.mocked(login).mockRejectedValue(new Error('network error'))
      const wrapper = mount(App)

      await submitLogin(wrapper)

      expect(wrapper.find('[role="alert"]').text()).toBe('ログインに失敗しました')
      expect(wrapper.find('input[name="username"]').exists()).toBe(true)
    })

    it('ログアウトすると、認証情報を捨ててログイン画面に戻り、一覧も消える', async () => {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone(existingBooks))
      const wrapper = await mountLoggedIn()

      await wrapper.find('.logout').trigger('click')

      expect(clearCredentials).toHaveBeenCalledTimes(1)
      expect(wrapper.find('input[name="username"]').exists()).toBe(true)
      expect(wrapper.text()).not.toContain('羅生門')
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('ログアウトしてもう一度ログインすると、一覧を取得し直す', async () => {
      const wrapper = await mountLoggedIn()
      await wrapper.find('.logout').trigger('click')

      await submitLogin(wrapper)

      expect(fetchBooks).toHaveBeenCalledTimes(2)
    })

    it('一覧の取得で 401 が返ると、ログイン画面に戻り、ログインし直すよう伝える', async () => {
      vi.mocked(fetchBooks).mockRejectedValue(new UnauthorizedError())
      const wrapper = await mountLoggedIn()

      expect(clearCredentials).toHaveBeenCalledTimes(1)
      expect(wrapper.find('input[name="username"]').exists()).toBe(true)
      expect(wrapper.find('[role="alert"]').text()).toBe(
        'ログインが必要です。もう一度ログインしてください',
      )
    })

    it('本の追加で 401 が返ると、ログイン画面に戻る', async () => {
      vi.mocked(createBook).mockRejectedValue(new UnauthorizedError())
      const wrapper = await mountLoggedIn()

      await wrapper.find('input[name="title"]').setValue('こころ')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.find('input[name="username"]').exists()).toBe(true)
      expect(wrapper.find('[role="alert"]').text()).toBe(
        'ログインが必要です。もう一度ログインしてください',
      )
    })
  })

  describe('一覧の取得', () => {
    it('表示したときに一覧を取得し、取得した本を表示する', async () => {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone(existingBooks))
      const wrapper = await mountLoggedIn()

      await flushPromises()

      expect(fetchBooks).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('羅生門')
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it('取得している間は読み込み中を表示し、追加ボタンを無効にする', async () => {
      // resolve を呼ぶまで終わらない Promise を返し、取得中の画面を確認できるようにする
      let resolveFetch: (books: Book[]) => void = () => {}
      vi.mocked(fetchBooks).mockReturnValue(
        new Promise<Book[]>((resolve) => {
          resolveFetch = resolve
        }),
      )
      const wrapper = await mountLoggedIn()
      await wrapper.find('input[name="title"]').setValue('こころ')

      expect(wrapper.find('[role="status"]').text()).toBe('読み込み中…')
      // 取得中は BookList を出さないので「まだ本が登録されていません」も出ない
      expect(wrapper.text()).not.toContain('まだ本が登録されていません')
      expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()

      resolveFetch(structuredClone(existingBooks))
      await flushPromises()

      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('羅生門')
      expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
    })

    it('取得に失敗するとエラーを表示する', async () => {
      vi.mocked(fetchBooks).mockRejectedValue(new Error('network error'))
      const wrapper = await mountLoggedIn()

      await flushPromises()

      expect(wrapper.find('[role="alert"]').text()).toBe('本の一覧の取得に失敗しました')
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })
  })

  describe('本の追加', () => {
    it('追加に成功すると一覧に本が表示され、フォームが空になり、エラーは表示されない', async () => {
      const wrapper = await mountLoggedIn()
      await flushPromises()

      await wrapper.find('input[name="title"]').setValue('こころ')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(createBook).toHaveBeenCalledTimes(1)
      expect(wrapper.find('.book-list').text()).toContain('こころ')
      expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe('')
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('追加に失敗するとエラーを表示し、フォームの入力を残す', async () => {
      vi.mocked(createBook).mockRejectedValueOnce(new Error('network error'))
      const wrapper = await mountLoggedIn()
      await flushPromises()

      await wrapper.find('input[name="title"]').setValue('こころ')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.find('[role="alert"]').text()).toBe('本の追加に失敗しました')
      expect((wrapper.find('input[name="title"]').element as HTMLInputElement).value).toBe('こころ')
    })

    it('登録を待っている間は追加ボタンが無効になり、もう一度送信しても登録は 1 回だけ', async () => {
      // resolve を呼ぶまで終わらない Promise を返し、登録の途中の画面を確認できるようにする
      let resolveCreate: (book: Book) => void = () => {}
      vi.mocked(createBook).mockReturnValue(
        new Promise<Book>((resolve) => {
          resolveCreate = resolve
        }),
      )
      const wrapper = await mountLoggedIn()
      await flushPromises()

      await wrapper.find('input[name="title"]').setValue('こころ')
      await wrapper.find('form').trigger('submit')
      // 二度押し（Enter キーでの送信も含む）を想定して、もう一度送信する
      await wrapper.find('form').trigger('submit')

      expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
      expect(createBook).toHaveBeenCalledTimes(1)

      resolveCreate({ ...newBook })
      await flushPromises()

      // 登録が終わるとフォームは空に戻る（タイトルが空なのでボタンはまだ無効）。
      // 次の本を入力すれば、また押せるようになる
      await wrapper.find('input[name="title"]').setValue('坊っちゃん')
      expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
    })
  })

  describe('本の削除', () => {
    it('削除に成功すると一覧から本が消える', async () => {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone(existingBooks))
      const wrapper = await mountLoggedIn()
      await flushPromises()

      await wrapper.find('.book-item__delete').trigger('click')
      await flushPromises()

      expect(deleteBook).toHaveBeenCalledWith('a')
      expect(wrapper.text()).not.toContain('羅生門')
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('削除に失敗するとエラーを表示し、本は一覧に残る', async () => {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone(existingBooks))
      vi.mocked(deleteBook).mockRejectedValueOnce(new Error('network error'))
      const wrapper = await mountLoggedIn()
      await flushPromises()

      await wrapper.find('.book-item__delete').trigger('click')
      await flushPromises()

      expect(wrapper.find('[role="alert"]').text()).toBe('本の削除に失敗しました')
      expect(wrapper.text()).toContain('羅生門')
    })
  })

  describe('本の編集', () => {
    /** 既存の本を表示した状態で App を作り、本 a の「編集」を押すところまで済ませる */
    async function mountAndStartEditing(): Promise<ReturnType<typeof mount<typeof App>>> {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone(existingBooks))
      const wrapper = await mountLoggedIn()
      await flushPromises()
      await wrapper.find('.book-item__edit').trigger('click')
      return wrapper
    }

    it('「編集」を押すと、その本の内容がフォームに入り、更新用の表示になる', async () => {
      const wrapper = await mountAndStartEditing()

      expect(titleValue(wrapper)).toBe('羅生門')
      expect(wrapper.find('button[type="submit"]').text()).toBe('更新')
    })

    it('更新に成功すると、一覧の本が書き換わり、フォームは空の追加用に戻る', async () => {
      const wrapper = await mountAndStartEditing()

      await wrapper.find('input[name="title"]').setValue('羅生門（改版）')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(updateBook).toHaveBeenCalledWith('a', {
        title: '羅生門（改版）',
        author: '芥川龍之介',
        finishedDate: '2026-09-01',
        review: '',
      })
      // 追加ではなく更新として扱う
      expect(createBook).not.toHaveBeenCalled()
      expect(wrapper.find('.book-list').text()).toContain('羅生門（改版）')
      expect(titleValue(wrapper)).toBe('')
      expect(wrapper.find('button[type="submit"]').text()).toBe('追加')
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('更新に失敗するとエラーを表示し、編集中の入力を残す', async () => {
      vi.mocked(updateBook).mockRejectedValueOnce(new Error('network error'))
      const wrapper = await mountAndStartEditing()

      await wrapper.find('input[name="title"]').setValue('羅生門（改版）')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(wrapper.find('[role="alert"]').text()).toBe('本の更新に失敗しました')
      expect(titleValue(wrapper)).toBe('羅生門（改版）')
      expect(wrapper.find('button[type="submit"]').text()).toBe('更新')
      // 一覧は元のまま
      expect(wrapper.find('.book-item__title').text()).toBe('羅生門')
    })

    it('更新を待っている間は、更新ボタンもキャンセルボタンも無効になる', async () => {
      // resolve を呼ぶまで終わらない Promise を返し、更新の途中の画面を確認できるようにする
      let resolveUpdate: (book: Book) => void = () => {}
      vi.mocked(updateBook).mockReturnValue(
        new Promise<Book>((resolve) => {
          resolveUpdate = resolve
        }),
      )
      const wrapper = await mountAndStartEditing()

      await wrapper.find('form').trigger('submit')
      await wrapper.find('form').trigger('submit')

      expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
      expect(wrapper.find('.book-form__cancel').attributes('disabled')).toBeDefined()
      expect(updateBook).toHaveBeenCalledTimes(1)

      resolveUpdate({ ...updatedBook })
      await flushPromises()
    })

    it('キャンセルを押すと、更新せずにフォームが空の追加用に戻る', async () => {
      const wrapper = await mountAndStartEditing()

      await wrapper.find('.book-form__cancel').trigger('click')

      expect(updateBook).not.toHaveBeenCalled()
      expect(titleValue(wrapper)).toBe('')
      expect(wrapper.find('button[type="submit"]').text()).toBe('追加')
    })

    it('編集中の本を削除すると、編集をやめてフォームが空の追加用に戻る', async () => {
      const wrapper = await mountAndStartEditing()

      await wrapper.find('.book-item__delete').trigger('click')
      await flushPromises()

      expect(titleValue(wrapper)).toBe('')
      expect(wrapper.find('button[type="submit"]').text()).toBe('追加')
    })

    it('編集中の本の削除に失敗したときは、編集を続ける', async () => {
      vi.mocked(deleteBook).mockRejectedValueOnce(new Error('network error'))
      const wrapper = await mountAndStartEditing()

      await wrapper.find('.book-item__delete').trigger('click')
      await flushPromises()

      expect(titleValue(wrapper)).toBe('羅生門')
      expect(wrapper.find('button[type="submit"]').text()).toBe('更新')
    })
  })

  describe('検索', () => {
    const bookByKawabata: Book = {
      id: 'b',
      title: '雪国',
      author: '川端康成',
      finishedDate: '',
      review: '',
    }

    /** 2 冊表示した状態で App を作る */
    async function mountWithTwoBooks(): Promise<ReturnType<typeof mount<typeof App>>> {
      vi.mocked(fetchBooks).mockResolvedValue(structuredClone([...existingBooks, bookByKawabata]))
      const wrapper = await mountLoggedIn()
      await flushPromises()
      return wrapper
    }

    /**
     * 検索欄から search が emit されたことにする。
     * 入力が止まるまで待つ仕組み（デバウンス）は BookSearch のテストで確認済みなので、ここでは省く
     */
    async function search(
      wrapper: ReturnType<typeof mount<typeof App>>,
      keyword: string,
    ): Promise<void> {
      wrapper.findComponent(BookSearch).vm.$emit('search', keyword)
      await flushPromises()
    }

    it('検索すると、検索語で一覧を取り直し、結果だけを表示する', async () => {
      const wrapper = await mountWithTwoBooks()
      vi.mocked(fetchBooks).mockResolvedValue([structuredClone(bookByKawabata)])

      await search(wrapper, '川端')

      expect(fetchBooks).toHaveBeenLastCalledWith('川端')
      expect(wrapper.find('.book-list').text()).toContain('雪国')
      expect(wrapper.find('.book-list').text()).not.toContain('羅生門')
    })

    it('検索して 0 件のときは「見つかりませんでした」を表示する', async () => {
      const wrapper = await mountWithTwoBooks()
      vi.mocked(fetchBooks).mockResolvedValue([])

      await search(wrapper, '存在しない')

      expect(wrapper.find('.book-list__empty').text()).toBe('条件に合う本が見つかりませんでした')
    })

    it('検索語を空に戻すと全件を表示し、0 件の文言も元に戻る', async () => {
      const wrapper = await mountWithTwoBooks()
      vi.mocked(fetchBooks).mockResolvedValue([])
      await search(wrapper, '存在しない')

      vi.mocked(fetchBooks).mockResolvedValue([])
      await search(wrapper, '')

      expect(fetchBooks).toHaveBeenLastCalledWith('')
      expect(wrapper.find('.book-list__empty').text()).toBe('まだ本が登録されていません')
    })

    it('検索に失敗するとエラーを表示する', async () => {
      const wrapper = await mountWithTwoBooks()
      vi.mocked(fetchBooks).mockRejectedValue(new Error('network error'))

      await search(wrapper, '川端')

      expect(wrapper.find('[role="alert"]').text()).toBe('本の一覧の取得に失敗しました')
    })

    it('編集中の本が検索で一覧から外れても、編集は続ける', async () => {
      const wrapper = await mountWithTwoBooks()
      // 羅生門（1 冊目）の編集を始めて、入力を書き換える
      await wrapper.find('.book-item__edit').trigger('click')
      await wrapper.find('input[name="title"]').setValue('羅生門（編集中）')
      vi.mocked(fetchBooks).mockResolvedValue([structuredClone(bookByKawabata)])

      await search(wrapper, '川端')

      expect(titleValue(wrapper)).toBe('羅生門（編集中）')
      expect(wrapper.find('button[type="submit"]').text()).toBe('更新')
    })
  })
})
