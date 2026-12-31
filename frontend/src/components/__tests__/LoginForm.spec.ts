import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LoginForm from '../LoginForm.vue'

/** ユーザー名とパスワードを入力する */
async function fill(
  wrapper: ReturnType<typeof mount<typeof LoginForm>>,
  username: string,
  password: string,
): Promise<void> {
  await wrapper.find('input[name="username"]').setValue(username)
  await wrapper.find('input[name="password"]').setValue(password)
}

describe('LoginForm', () => {
  it('パスワード欄は入力した文字が見えない type="password" にする', () => {
    const wrapper = mount(LoginForm)

    expect(wrapper.find('input[name="password"]').attributes('type')).toBe('password')
  })

  it('入力して送信すると、ユーザー名とパスワードを submit で emit する', async () => {
    const wrapper = mount(LoginForm)
    await fill(wrapper, 'demo', 'demo-password')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([[{ username: 'demo', password: 'demo-password' }]])
  })

  it('ユーザー名の前後の空白は取り除き、パスワードの空白はそのまま送る', async () => {
    const wrapper = mount(LoginForm)
    await fill(wrapper, ' demo ', ' pass ')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([[{ username: 'demo', password: ' pass ' }]])
  })

  it.each([
    ['ユーザー名が空', '', 'demo-password'],
    ['ユーザー名が空白だけ', '   ', 'demo-password'],
    ['パスワードが空', 'demo', ''],
  ])('%s のときは、ボタンが無効で送信もされない', async (_, username, password) => {
    const wrapper = mount(LoginForm)
    await fill(wrapper, username, password)

    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.emitted('submit')).toBeUndefined()
  })

  it('disabled のときは、入力していても送信されない', async () => {
    const wrapper = mount(LoginForm, { props: { disabled: true } })
    await fill(wrapper, 'demo', 'demo-password')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.emitted('submit')).toBeUndefined()
  })

  it('errorMessage を渡すと表示し、渡さなければ何も出さない', async () => {
    const wrapper = mount(LoginForm)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    await wrapper.setProps({ errorMessage: 'ユーザー名またはパスワードが違います' })

    expect(wrapper.find('[role="alert"]').text()).toBe('ユーザー名またはパスワードが違います')
  })
})
