import { HDNodeWallet } from 'ethers';

// In-memory holder for the DECRYPTED Ethereum wallet (test wallet).
//
// The private key is persisted only in its AES-GCM-encrypted form (IndexedDB).
// This module holds the decrypted copy in memory for the current session,
// so it can be handed to a ZK worker as a witness. It is cleared on logout.
export interface Wallet {
  address: string;
  privateKey: string;
}

let wallet: Wallet | null = null;

export function setWallet(w: Wallet | null): void {
  wallet = w;
}

export function getWallet(): Wallet | null {
  return wallet;
}

export function clearWallet(): void {
  wallet = null;
}

const TEST_MNEMONIC = 'test test test test test test test test test test test junk';

export function getTestWallet(accountIndex: number): HDNodeWallet {
  if (
    !Number.isSafeInteger(accountIndex) ||
    accountIndex < 0 ||
    accountIndex >= 10
  ) {
    throw new Error('Invalid test account index');
  }

  return HDNodeWallet.fromPhrase(
    TEST_MNEMONIC,
    undefined,
    `m/44'/60'/0'/0/${accountIndex}`,
  );
}

const TEST_ACCOUNT_INDEX_KEY = 'test-account-index';

export function getNextTestAccountIndex(): number {
  const storedIndex = localStorage.getItem(TEST_ACCOUNT_INDEX_KEY);

  let accountIndex = storedIndex === null ? 1 : Number(storedIndex);

  if (!Number.isSafeInteger(accountIndex) || accountIndex < 1) {
    throw new Error('Invalid test account index');
  }

  // 10 이상이면 1부터 다시 시작
  if (accountIndex >= 10) {
    accountIndex = 1;
  }

  // 다음 인덱스 저장 (9 다음은 1)
  const nextIndex = accountIndex >= 9 ? 1 : accountIndex + 1;

  localStorage.setItem(
    TEST_ACCOUNT_INDEX_KEY,
    String(nextIndex),
  );

  return accountIndex;
}
