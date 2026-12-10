import test from "node:test";
import assert from "node:assert/strict";
import {
  encryptContent,
  decryptContent,
  ENCRYPTION_VERSION,
} from "../crypto/content-encryption.js";
import { DATA_BLOCK_NUM, DATA_BLOCK_BYTES } from "../crypto/poseidon.js";

const PLAIN_TEXT_LENGTH_BYTES = 3;
const PADDED_CONTENT_BYTES = DATA_BLOCK_NUM * DATA_BLOCK_BYTES;
const MAX_CONTENT_BYTES = PADDED_CONTENT_BYTES - PLAIN_TEXT_LENGTH_BYTES - 1;

const AUTHOR_PK_OWN = "8679292966549914781522984359010950067423950449345789524075911117536530257186";
function encryptAndDecrypt(originalText: string) {
  const encrypted = encryptContent(originalText, AUTHOR_PK_OWN);
  assert.equal(encrypted.success, true, encrypted.success ? "" : encrypted.reason);
  const result = encrypted.result!;
  const decrypted = decryptContent(
    result.encryptedData,
    BigInt(result.witness.dataEncKey),
    BigInt(result.witness.CT_r),
  );
  return { result, decrypted };
}

test("round-trip: 1바이트 ASCII", () => {
  const { decrypted } = encryptAndDecrypt("a");
  assert.equal(decrypted.toString("utf8"), "a");
});

test("round-trip: 한글(UTF-8 멀티바이트)", () => {
  const text = "안녕하세요. 테스트 소설입니다.";
  const { decrypted } = encryptAndDecrypt(text);
  assert.equal(decrypted.toString("utf8"), text);
});

test("round-trip: 최대 콘텐츠 크기", () => {
  const text = "x".repeat(MAX_CONTENT_BYTES);
  const { result, decrypted } = encryptAndDecrypt(text);
  assert.equal(result.encryptedData.length, DATA_BLOCK_NUM * 32);
  assert.equal(decrypted.toString("utf8"), text);
});

test("encryptContent: 결과 메타데이터", () => {
  const { result } = encryptAndDecrypt("hello");
  assert.equal(result.encryptedData.length, DATA_BLOCK_NUM * 32);
  assert.equal(result.encryptionVersion, ENCRYPTION_VERSION);
  assert.ok(result.encryptedDataKey.length > 0);
  assert.ok(result.ctR.length > 0);
  assert.ok(result.hK.length > 0);
  assert.ok(result.hData.length > 0);
  assert.ok(result.hCt.length > 0);
  assert.ok(result.pk_own.length > 0);
  assert.ok(result.witness.data.length === DATA_BLOCK_NUM);
  assert.ok(result.witness.CT_data.length === DATA_BLOCK_NUM);
});

test("encryptContent: 빈 originalText 거부", () => {
  const res = encryptContent("", AUTHOR_PK_OWN);
  assert.equal(res.success, false);
  assert.ok(res.reason);
});

test("encryptContent: 빈 authorPkOwn 거부", () => {
  const res = encryptContent("hello", "");
  assert.equal(res.success, false);
  assert.ok(res.reason);
});

test("encryptContent: 최대 크기 초과 거부", () => {
  const res = encryptContent("x".repeat(MAX_CONTENT_BYTES + 1), AUTHOR_PK_OWN);
  assert.equal(res.success, false);
  assert.ok(res.reason);
});

test("decryptContent: 잘못된 encryptedData 길이 거부", () => {
  assert.throws(
    () => decryptContent(new Uint8Array(10), 1n, 2n),
    /Invalid encrypted data length/,
  );
});

test("decryptContent: 변조된 암호문은 오류를 던진다", () => {
  const { result } = encryptAndDecrypt("hello");
  const corrupted = Uint8Array.from(result.encryptedData);
  // 마지막 블록(패딩 영역)의 1바이트를 변조 → unpadPlaintext가 실패해야 한다.
  corrupted[corrupted.length - 1] ^= 0xff;
  assert.throws(() =>
    decryptContent(corrupted, BigInt(result.witness.dataEncKey), BigInt(result.witness.CT_r)),
  );
});
