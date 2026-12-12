// ライセンスの接続先と購入 URL の設定（ここ 1 か所にまとめる）
//
// リリース前に LICENSE_ENV を 'production' にすること。
// 「REPLACE_」で始まる値は、Stripe の Payment Link 作成後に差し替える。
// AIPrompter Pro は買い切り（lifetime）なので、カスタマーポータルの URL は持たない。
// 通常スクリプト（ページの <script>）として読み込む。

(function () {
  const LICENSE_ENV = 'sandbox';

  const ENVIRONMENTS = {
    sandbox: {
      apiBase: 'https://license-api-sandbox.m-masaki-sm.workers.dev',
      checkoutUrls: {
        pro: 'REPLACE_SANDBOX_PAYMENT_LINK'
      }
    },
    production: {
      apiBase: 'https://license-api.m-masaki-sm.workers.dev',
      checkoutUrls: {
        pro: 'REPLACE_PRODUCTION_PAYMENT_LINK'
      }
    }
  };

  globalThis.AIPROMPTER_LICENSE_CONFIG = Object.freeze({
    env: LICENSE_ENV,
    product: 'aiprompter',
    instancePrefix: 'aiprompter',
    portalUrl: '',
    ...ENVIRONMENTS[LICENSE_ENV]
  });
})();
