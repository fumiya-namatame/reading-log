package com.example.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Spring Security の設定。
 * どの URL にログインを求めるか、ログインの方式、ログインできるユーザーを決める。
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    /**
     * URL ごとのアクセスのルールと、ログインの方式を決める。
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                // /api/ で始まる URL はログイン必須。それ以外は誰でもアクセスできる
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll())
                // HTTP Basic 認証: リクエストごとに Authorization ヘッダーで ID とパスワードを送る方式。
                // 認証されていないときは 401 と「WWW-Authenticate: Basic」ヘッダーを返す
                .httpBasic(Customizer.withDefaults())
                // 毎回 ID とパスワードを送るので、ログイン状態をセッションに保存しない
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // 【段階 A の仮の設定】/api/** だけ CSRF 対策を外す（案 A）。
                // 段階 D でセッション（Cookie）ログインにするときに、案 B（csrf.spa()）へ切り替える。
                //
                // 今外してもよい理由:
                // - セッションを使わない Basic 認証なので、ログイン状態を表す Cookie がない
                // - API は JSON しか受け付けないので、他サイトのフォームから送られても 415 になる
                // - 他サイトから JSON を送ろうとすると、CORS のプリフライトで止まる
                // ただしブラウザは一度入力した Basic 認証の情報を自動で送るので、完全に安全なわけではない
                .csrf(csrf -> csrf.ignoringRequestMatchers("/api/**"));
        return http.build();
    }

    /**
     * パスワードのハッシュ化と照合に使う道具。BCrypt という方式を使う。
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /**
     * ログインできるユーザーの一覧。動作確認用に、メモリ上に固定の1人だけを登録する。
     *
     * ユーザー名とパスワードは application.properties から読む。
     * 平文のパスワードが設定ファイルに残るが、開発用の固定ユーザーだからよいことにしている。
     * 本番用のユーザー管理（DB への保存など）は、段階 B 以降で扱う。
     */
    @Bean
    public UserDetailsService userDetailsService(
            @Value("${app.demo-user.name}") String username,
            @Value("${app.demo-user.password}") String rawPassword,
            PasswordEncoder passwordEncoder) {
        UserDetails user = User.withUsername(username)
                // メモリ上にも平文ではなく、BCrypt でハッシュ化した値を保存する
                .password(passwordEncoder.encode(rawPassword))
                .roles("USER")
                .build();
        return new InMemoryUserDetailsManager(user);
    }
}
