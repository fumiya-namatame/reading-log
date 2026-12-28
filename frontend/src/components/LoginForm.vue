<script setup lang="ts">
import { computed, reactive } from 'vue'
import type { LoginInput } from '@/types/auth'

const props = defineProps<{
  /** true のあいだは送信できない（ログインの確認中など） */
  disabled?: boolean
  /** ログインに失敗したときなどに出すメッセージ（null・未指定なら出さない） */
  errorMessage?: string | null
}>()

const emit = defineEmits<{
  submit: [input: LoginInput]
}>()

const form = reactive<LoginInput>({ username: '', password: '' })

/** 無効にされておらず、ユーザー名とパスワードの両方が入力されていれば送信できる */
const canSubmit = computed(
  () => !props.disabled && form.username.trim() !== '' && form.password !== '',
)

function handleSubmit(): void {
  if (!canSubmit.value) return
  // ユーザー名の前後の空白は入力ミスとみなして取り除く。パスワードは空白も含めてそのまま送る
  emit('submit', { username: form.username.trim(), password: form.password })
}
</script>

<template>
  <section class="login-form">
    <h2>ログイン</h2>
    <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
    <form @submit.prevent="handleSubmit">
      <label>
        ユーザー名
        <input v-model="form.username" name="username" type="text" autocomplete="username" />
      </label>
      <label>
        パスワード
        <input
          v-model="form.password"
          name="password"
          type="password"
          autocomplete="current-password"
        />
      </label>
      <div>
        <button type="submit" :disabled="!canSubmit">ログイン</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

input {
  padding: 0.5rem;
  font: inherit;
}

button {
  padding: 0.5rem 1.5rem;
}

.error {
  margin-bottom: 0.75rem;
  padding: 0.75rem 1rem;
  border: 1px solid #d33;
  border-radius: 4px;
  color: #b00;
  background: #fff0f0;
}
</style>
