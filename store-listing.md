# AIPrompter — Chrome Web Store 掲載文（v0.3.0）

## 短い説明（132 文字以内）
Type / in ChatGPT, Claude or Gemini to instantly insert your saved prompt templates — with {{variables}} for dynamic values.

## 詳細な説明
AIPrompter turns your best prompts into one-keystroke shortcuts.

Type "/" in ChatGPT, Claude or Gemini, pick a template from the dropdown, and it is inserted right where you are typing. No more copy-pasting the same instructions again and again.

★ Features
• Type / to open your prompt list in any supported AI chat
• Filter by typing (e.g. "/sum") — use ↑ ↓ to choose, Enter to insert, Esc to close
• {{variables}}: write "Email {{recipient}} about {{topic}}" and fill in the blanks in a small dialog before inserting
• Manage prompts from the toolbar popup (add, edit, delete)
• Works on chatgpt.com, claude.ai and gemini.google.com
• Starter prompts included: summarize in 3 bullets, translate to Japanese, fix grammar, explain code, and a professional email with {{recipient}} and {{topic}}
• No account needed — your prompts are stored only in your browser

★ Free vs Pro
• Free: up to 10 prompt templates, with every feature above (including {{variables}})
• Pro ($6.99, one-time purchase — no subscription): unlimited prompt templates

Buy Pro from the extension's Settings (⚙) screen. Payment is handled securely by Stripe. After checkout you will see your license key; paste it into Settings → License Key and click "Activate". One key works in up to 3 browsers.

Already bought Pro through our previous store (Lemon Squeezy)? Your license keeps working — it is moved over automatically.

★ Privacy
AIPrompter never reads or sends what you type into AI chats and uses no analytics or tracking. Only your license key and a random installation ID are sent to our license server, and only to check your Pro license.
Privacy policy: https://saitoomasaki.github.io/ai-prompter/privacy-policy.html

## カテゴリ
ツール（Tools）— 公開中の設定のまま変えない

## 公開中（v0.2.0）の掲載から変わる点
- 価格: 「PRO FEATURES (¥980 one-time)」→ $6.99 one-time
- `{{variable}}` を Pro 機能として書いていた → 無料の機能に移す（実装も方針も無料）
- 「No data collection.」→ 削除。ライセンスキーとインストール ID をライセンスサーバーに送るため、上の Privacy 段落に置き換える
- 購入方法（Stripe・キーを Settings に入力・3 台まで）と、LS で購入した人の自動移行を追記

## プライバシーへの取り組み（CWS ダッシュボード）
- 単一用途: Insert saved prompt templates into AI chat inputs by typing "/".
- storage の使用理由: Saves the user's prompt templates and Pro license status locally.
- ホスト権限: なし（v0.3.0 で api.lemonsqueezy.com を削除。content_scripts の対象は chatgpt.com / chat.openai.com / claude.ai / gemini.google.com）
- リモートコード: 使用しない
- データの使用: 公開中は「収集しない」になっているので、「認証情報」（ライセンスキー）にチェックを入れる。個人を特定できる情報・閲覧履歴・ウェブサイトのコンテンツは収集しない（購入時のメールは Stripe が収集し、拡張は扱わない）
- 3 つの開示事項（販売しない・用途外に使わない・信用評価に使わない）にチェック
