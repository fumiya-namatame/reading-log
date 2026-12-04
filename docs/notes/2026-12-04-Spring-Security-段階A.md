# Spring Security 段階 A（/api/** をログイン必須にする）

## 今回のテーマ・やったこと

- Spring Security を追加し、`/api/**` を HTTP Basic 認証でログイン必須にした（段階 A）
- ログインできるのは、メモリ上の固定ユーザー1人（`demo` / `demo-password`）だけ。パスワードは BCrypt でハッシュ化して持つ
- CSRF の扱いの選択肢を比べ、段階 A では「`/api/**` だけ CSRF の確認を外す（案 A）」に決めた
- 401 で落ちるようになった `BookControllerTest` を直し、認証のテストを4件追加した（全 49 件成功）
- 作業は `feature/add-spring-security` ブランチで行う

## 学んだこと

### starter を入れただけで起きること

- `spring-boot-starter-security` を `backend/pom.xml` に追加しただけで、Spring Boot の自動設定によって全 URL がログイン必須になる
- ランダムなパスワードのユーザー `user` が自動で作られ、ログに `Using generated security password: ...` と出る
- このとき既存の Controller テストは、GET が 401、POST・PUT・DELETE が 403 で失敗した。403 は、ログインの確認より先に CSRF の確認で止められていたため

### SecurityConfig で使ったアノテーションとクラス

ファイル: `backend/src/main/java/com/example/backend/config/SecurityConfig.java`

- `@Configuration`: 設定用のクラスで、中の `@Bean` メソッドが部品を作ることを Spring に伝える
- `@Bean`: メソッドが返すオブジェクトを、Spring が管理する部品にする。`BookController` に `BookService` が渡されるのと同じ仕組みで、ほかの場所から使える
- `@EnableWebSecurity`: Spring Security の Web 用の仕組みを有効にする。Boot では省略しても有効になるが、設定の場所を分かりやすくするために付けた
- `@Value("${app.demo-user.name}")`: `application.properties` の値を引数に入れる
- `HttpSecurity`: セキュリティのルールを、メソッドをつなげて組み立てる道具
- `SecurityFilterChain`: 完成したルールの集まり。リクエストは Controller に届く前にこのフィルターの列を通る。401 や 403 はここで返り、Controller は呼ばれない
- `SessionCreationPolicy.STATELESS`: ログイン状態をセッションに保存しない。Basic 認証は毎回 ID とパスワードを送るので要らない
- `UserDetails` / `User`: 1人分のユーザー情報（名前・ハッシュ化したパスワード・権限）
- `UserDetailsService`: ログインのときに、名前からユーザーを探す役。`InMemoryUserDetailsManager` はユーザーをメモリ上に持つ実装
- `PasswordEncoder` / `BCryptPasswordEncoder`: パスワードのハッシュ化と照合をする道具

### BCrypt

- `encode()` は元に戻せない `$2a$10$...` のような文字列を作る。ソルト（毎回変わるランダムな値）が入るので、同じパスワードでも毎回違う文字列になる
- ログインのときは `matches(入力された平文, 保存されたハッシュ)` で照合する。ハッシュの中にソルトが入っているので照合できる
- `$10$` は計算の重さ（2の10乗回）。わざと遅くして総当たりを難しくしている

### CSRF の案 A と案 B の違い

1. 案 A は `/api/**` の CSRF の確認を外す。セッションなしの Basic 認証だから成り立つ方法で、JSON 限定と CORS のプリフライトという別の仕組みに守りを任せている
2. 案 B はサーバーが `XSRF-TOKEN` Cookie でトークンを渡し、フロントがそれを `X-XSRF-TOKEN` ヘッダーで送り返す。他サイトはこの Cookie を読めないので、なりすましのリクエストを見分けられる
3. 案 B は、ブラウザが Cookie を自動で送るセッションログイン（段階 D）で必要になる。そのため案 A は段階 A だけの仮の設定

- 何もしない（デフォルト）と、POST・PUT・DELETE がすべて 403 になって SPA から使えない
- 案 A でも完全に安全なわけではない。ブラウザは一度入力した Basic 認証の情報を自動で送るので、理屈の上では CSRF の対象に残る
- 実際に curl でフォーム形式（`-d 'title=x'`）の POST を送ると 415 になり、「JSON 限定」の守りが効いていることを確かめた

### テストでの扱い

ファイル: `backend/src/test/java/com/example/backend/controller/BookControllerTest.java`

- `@Import(SecurityConfig.class)`: `@WebMvcTest` は自分で作った `@Configuration` を読み込まない。付けないと自動設定のまま動き、本番と違うルールでテストされる
- `@WithMockUser`: 「ログイン済みの偽ユーザー」としてテストを実行する。パスワードの照合はしない。クラスに付けると `@Nested` の内側にも引き継がれる
- `@WithAnonymousUser`: 外側の `@WithMockUser` を打ち消して「未ログイン」にする
- `.with(httpBasic("demo", "demo-password"))`: `Authorization` ヘッダーを付ける。`@WithMockUser` と違い、`SecurityConfig` の固定ユーザーと BCrypt で本当に照合される

## 自分で書いたコードと、その意味

なし（今回のコードは Claude が書いた。まだコミットしていない）

## つまずいた点・疑問

- `/note` が使えなかった
  - 原因: Claude Code を `reading-log/` ではなく、1つ上の `~/projects` で起動していた。Claude Code は起動したディレクトリ（とその親）の `.claude/` しか読まないので、`reading-log/.claude/commands/note.md` が読み込まれなかった
  - 同じ理由で、`reading-log/.claude/settings.json` の hooks（危険な操作のブロック、終了時の型チェック・テスト）も動いていなかった
  - 解決: 今回は Claude が `note.md` の手順を読んで、その通りにメモを作った。次からは `reading-log/` で起動する
- 作業を `main` の上で始めてしまった。コミット前だったので、`git switch -c feature/add-spring-security` で変更をそのまま新しいブランチへ持ち越せた
- Step 2 の時点では、正しいパスワードでも POST が 403 だった。原因は CSRF の確認で、案 A を反映したら 201 になった

## 次にやること・調べたいこと

- 段階 A の変更をコミットして PR を作る
- **段階 B（ユーザー登録）に進む前に、CSRF の仮の設定（案 A）を見直す**
- 段階 D でセッション（Cookie）ログインにするときに、案 B（`csrf.spa()`）へ切り替える。フロントの `bookApi.ts` の変更も要る
- H2 コンソール（`/h2-console`）は `/api/**` の外なので、今は誰でもアクセスできる。扱いをあとで考える
- フロントエンドで 401 が返ったときの扱い
