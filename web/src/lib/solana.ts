import 'server-only';
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createNoopSigner,
  createSolanaRpc,
  createTransactionMessage,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  getUtf8Encoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';

export const CLUSTER = (process.env.SOLANA_CLUSTER ?? 'devnet') as 'devnet' | 'mainnet-beta';
export const RPC_URL = process.env.SOLANA_RPC_URL ?? `https://api.${CLUSTER}.solana.com`;
export const rpc = createSolanaRpc(RPC_URL);

// The classic SPL Memo program: immutable, and explorers and RPC decode its memos.
const MEMO_PROGRAM = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

// Every token gets a deterministic "grave" address, derived from its mint.
// Nobody holds its key and it never needs to exist as an account: it is a tag.
// Each respects transaction includes it, so anyone can count a token's respects
// with getSignaturesForAddress(grave), with no program or database of ours.
export async function graveAddress(mint: string): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: MEMO_PROGRAM,
    seeds: ['necropolis-grave', getAddressEncoder().encode(address(mint))],
  });
  return pda;
}

// One shared tag on every respects transaction, for a global feed of all respects.
export async function hallAddress(): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({ programAddress: MEMO_PROGRAM, seeds: ['necropolis-hall'] });
  return pda;
}

function memoInstruction(text: string): Instruction {
  return { programAddress: MEMO_PROGRAM, accounts: [], data: new Uint8Array(getUtf8Encoder().encode(text)) };
}

// Builds an unsigned "pay respects" transaction for `account` to sign:
// a 0 SOL transfer to the token's grave tag (with the hall tag attached as a
// read-only reference, the same trick Solana Pay uses) plus a memo saying who it honours.
// The user pays only the network fee.
export async function buildRespectsTx(account: string, mint: string, symbol: string): Promise<string> {
  const payer = createNoopSigner(address(account));
  const [grave, hall] = await Promise.all([graveAddress(mint), hallAddress()]);
  const transfer = getTransferSolInstruction({ source: payer, destination: grave, amount: 0n });
  const tagged = { ...transfer, accounts: [...transfer.accounts, { address: hall, role: AccountRole.READONLY }] };
  const clean = symbol.replace(/[^\p{L}\p{N} $._-]/gu, '').slice(0, 24);
  const memo = memoInstruction(`F. Necropolis: respects paid to ${clean} (${mint})`);

  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions([tagged, memo], m),
  );
  return getBase64EncodedWireTransaction(compileTransaction(message));
}

// Counts successful respects transactions that tagged this token's grave.
export async function countRespects(mint: string): Promise<number> {
  const grave = await graveAddress(mint);
  const sigs = await rpc.getSignaturesForAddress(grave, { limit: 1000, commitment: 'confirmed' }).send();
  return sigs.filter((s) => s.err === null).length;
}

export function explorerTx(sig: string) {
  return `https://explorer.solana.com/tx/${sig}${CLUSTER === 'mainnet-beta' ? '' : `?cluster=${CLUSTER}`}`;
}
