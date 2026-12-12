'use strict';

// ライセンス処理（src/licensing/）の単体テスト
// chrome.storage.local と fetch をモックし、通常スクリプトを vm で読み込む。
//   node --test tests/license.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SCRIPTS = [
  'src/licensing/license-client.classic.js',
  'src/licensing/license-config.js',
  'src/licensing/license.js'
];
const DAY = 24 * 60 * 60 * 1000;

function createArea(initial) {
  const data = structuredClone(initial || {});
  return {
    data,
    async get(keys) {
      const ks = Array.isArray(keys) ? keys : typeof keys === 'string' ? [keys] : Object.keys(keys || data);
      const out = {};
      for (const k of ks) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(items) {
      Object.assign(data, structuredClone(items));
    },
    async remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
    }
  };
}

/** モック付きの実行環境を作る。apiHandler(action, params) が { status, body } か 'network' を返す */
function createEnv(local = {}, apiHandler = () => 'network') {
  const localArea = createArea(local);
  const calls = [];

  async function fetchImpl(url, opts) {
    const action = url.split('/').pop();
    const params = JSON.parse(opts.body);
    calls.push({ url, action, params });
    const result = await apiHandler(action, params);
    if (result === 'network') throw new Error('network down');
    return { status: result.status || 200, json: async () => result.body };
  }

  const context = vm.createContext({
    chrome: { storage: { local: localArea, onChanged: { addListener() {}, removeListener() {} } } },
    fetch: fetchImpl,
    crypto: globalThis.crypto,
    AbortController,
    setTimeout,
    clearTimeout
  });
  context.globalThis = context;
  for (const file of SCRIPTS) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
  }
  return { context, local: localArea.data, calls, license: context.AIPrompterLicense };
}

function okBody(product = 'aiprompter', extra = {}) {
  return {
    activated: true,
    valid: true,
    license_key: { status: 'active', key: 'K', expires_at: null },
    instance: { id: 'inst-1' },
    meta: { product, plan: 'pro', type: 'lifetime' },
    ...extra
  };
}

const PROMPTS = [{ id: 'x', title: 'Mine', content: 'hello' }];

test('config は aiprompter / license-api の接続先を持つ', () => {
  const { context } = createEnv();
  const cfg = context.AIPROMPTER_LICENSE_CONFIG;
  assert.equal(cfg.product, 'aiprompter');
  assert.equal(cfg.instancePrefix, 'aiprompter');
  assert.match(cfg.apiBase, /^https:\/\/license-api(-sandbox)?\.m-masaki-sm\.workers\.dev$/);
  assert.ok(cfg.env === 'sandbox' || cfg.env === 'production');
});

test('本番設定なら決済リンクは Stripe の本番 URL', () => {
  const { context } = createEnv();
  const cfg = context.AIPROMPTER_LICENSE_CONFIG;
  if (cfg.env !== 'production') return;
  assert.match(cfg.checkoutUrls.pro, /^https:\/\/buy\.stripe\.com\/(?!test_)/);
  assert.equal(cfg.apiBase, 'https://license-api.m-masaki-sm.workers.dev');
});

test('キーなし → Free、通信しない', async () => {
  const env = createEnv({ prompts: PROMPTS }, () => assert.fail('通信してはいけない'));
  const status = await env.license.revalidateIfNeeded(true);
  assert.equal(status.isPro, false);
  assert.equal(env.calls.length, 0);
});

test('local に保存された旧 LS キーを自動移行し、旧キーだけ消す（プロンプトは残す）', async () => {
  const env = createEnv({ licenseKey: ' LS-OLD-KEY ', proVerified: true, prompts: PROMPTS }, (action) => {
    assert.equal(action, 'activate');
    return { body: okBody() };
  });
  const status = await env.license.revalidateIfNeeded(false);
  assert.equal(status.isPro, true);
  assert.equal(env.calls[0].params.license_key, 'LS-OLD-KEY');
  assert.match(env.calls[0].params.instance_name, /^aiprompter-/);
  assert.equal(env.local.licenseKey, undefined);
  assert.equal(env.local.proVerified, undefined);
  assert.deepEqual(env.local.prompts, PROMPTS);
  assert.equal(env.local.license_v2.instance_id, 'inst-1');
  assert.equal((await env.license.getLicenseInfo()).reason, 'valid');
});

test('旧キーの移行に失敗しても 2027-03-31 までは Pro を維持し、旧キーは残す', async () => {
  const env = createEnv({ licenseKey: 'LS-OLD-KEY', proVerified: true }, () => 'network');
  const status = await env.license.revalidateIfNeeded(false);
  assert.equal(status.isPro, true);
  assert.equal(status.reason, 'legacy_migration_pending');
  assert.equal(env.local.licenseKey, 'LS-OLD-KEY');
  const computeStatus = env.context.LicenseClient.computeStatus;
  assert.equal(computeStatus(env.local.license_v2, Date.parse('2027-03-31T12:00:00Z')).isPro, true);
  assert.equal(computeStatus(env.local.license_v2, Date.parse('2027-04-01T00:00:01Z')).isPro, false);
});

test('移行失敗のあと、次回の再検証で移行が完了する', async () => {
  let online = false;
  const env = createEnv({ licenseKey: 'LS-OLD-KEY', proVerified: true }, () => (online ? { body: okBody() } : 'network'));
  assert.equal((await env.license.revalidateIfNeeded(false)).reason, 'legacy_migration_pending');
  online = true;
  const status = await env.license.revalidateIfNeeded(false);
  assert.equal(status.reason, 'valid');
  assert.equal(env.local.licenseKey, undefined);
});

test('proVerified が true でない旧キーは、移行に失敗したら Free', async () => {
  const env = createEnv({ licenseKey: 'LS-OLD-KEY' }, () => ({
    status: 404,
    body: { activated: false, error: 'license_key_not_found' }
  }));
  const status = await env.license.revalidateIfNeeded(false);
  assert.equal(status.isPro, false);
});

test('別商品のキーは拒否し、消費した instance を解除する', async () => {
  const env = createEnv({}, (action) => {
    if (action === 'activate') return { body: okBody('toneshift') };
    if (action === 'deactivate') return { body: { deactivated: true } };
    return assert.fail(`想定外: ${action}`);
  });
  const result = await env.license.activate('TSHIFT-XXXX');
  assert.equal(result.activated, false);
  assert.match(result.error, /different product/);
  assert.deepEqual(env.calls.map((c) => c.action), ['activate', 'deactivate']);
  assert.equal((await env.license.getStatus()).isPro, false);
});

test('買い切り: activate → Pro、返金（valid:false / disabled）で即 Free', async () => {
  let refunded = false;
  const env = createEnv({}, (action) => {
    if (action === 'activate') return { body: okBody() };
    if (action === 'validate') {
      return refunded
        ? { body: { valid: false, error: 'This license key has been disabled.', license_key: { status: 'disabled' }, meta: { product: 'aiprompter', type: 'lifetime' } } }
        : { body: okBody() };
    }
    return assert.fail(`想定外: ${action}`);
  });
  const act = await env.license.activate('AIPRM-AAAA-BBBB-CCCC-DDDD');
  assert.equal(act.activated, true);
  assert.equal((await env.license.getStatus()).isPro, true);
  refunded = true;
  const status = await env.license.revalidateIfNeeded(true);
  assert.equal(status.isPro, false);
  const info = await env.license.getLicenseInfo();
  assert.equal(info.reason, 'invalid');
  assert.equal(info.keyStatus, 'disabled');
  assert.equal(info.licenseKey, 'AIPRM-AAAA-BBBB-CCCC-DDDD');
});

test('24 時間以内は再検証しない', async () => {
  const env = createEnv({}, (action) => (action === 'activate' ? { body: okBody() } : assert.fail(`想定外: ${action}`)));
  await env.license.activate('AIPRM-AAAA');
  const status = await env.license.revalidateIfNeeded(false);
  assert.equal(status.isPro, true);
  assert.equal(env.calls.length, 1);
});

test('通信失敗は 7 日以内なら Pro 維持、超えたら Free', async () => {
  const env = createEnv({}, () => ({ body: okBody() }));
  await env.license.activate('AIPRM-AAAA');
  const state = env.local.license_v2;
  const computeStatus = env.context.LicenseClient.computeStatus;
  assert.equal(computeStatus(state, state.last_success_at + 6 * DAY).isPro, true);
  assert.equal(computeStatus(state, state.last_success_at + 8 * DAY).isPro, false);
});

test('deactivate で状態が消え、Free に戻る', async () => {
  const env = createEnv({}, (action) => ({ body: action === 'deactivate' ? { deactivated: true } : okBody() }));
  await env.license.activate('AIPRM-AAAA');
  const result = await env.license.deactivate();
  assert.equal(result.deactivated, true);
  assert.equal(env.local.license_v2, undefined);
  assert.equal((await env.license.getStatus()).isPro, false);
});

test('manifest に Lemon Squeezy の権限が残っていない', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.ok(!JSON.stringify(manifest).includes('lemonsqueezy'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, manifest.version);
});
