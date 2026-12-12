// ライセンスの接続先と購入 URL の設定（ここ 1 か所にまとめる）
//
// リリース前に LICENSE_ENV を 'production' にすること。
// 「REPLACE_」で始まる値は、Stripe の Payment Link 作成後に差し替える。
// AIPrompter Pro は買い切り（lifetime）なので、カスタマーポータルの URL は持たない。
// 通常スクリプト（ページの <script>）として読み込む。

(function () {
  const LICENSE_ENV = 'production';

  const ENVIRONMENTS = {
    sandbox: {
      apiBase: 'https://license-api-sandbox.m-masaki-sm.workers.dev',
      checkoutUrls: {
        pro: 'https://buy.stripe.com/test_6oUaEYdUjdSe55N944es00b'
      }
    },
    production: {
      apiBase: 'https://license-api.m-masaki-sm.workers.dev',
      checkoutUrls: {
        pro: 'https://buy.stripe.com/bJe4gz3972ZMb3R23YeIw03'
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
