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
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getSignatureFromTransaction,
  getTransactionDecoder,
  getProgramDerivedAddress,
  getUtf8Encoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Base64EncodedWireTransaction,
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

// True if a wire transaction is one of ours: it calls the memo program and carries the hall tag.
// Used so /api/send relays respects transactions only, not arbitrary ones.
export async function isRespectsTx(wireBase64: string): Promise<boolean> {
  try {
    const tx = getTransactionDecoder().decode(getBase64Encoder().encode(wireBase64));
    const msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
    const keys = msg.staticAccounts.map(String);
    return keys.includes(String(MEMO_PROGRAM)) && keys.includes(String(await hallAddress()));
  } catch {
    return false;
  }
}

// Sends a signed transaction to our cluster and waits for confirmation.
// Returns the signature, or throws with a message a person can act on.
export async function sendAndConfirm(wireBase64: string, timeoutMs = 30_000): Promise<string> {
  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(wireBase64));
  const sig = getSignatureFromTransaction(tx);
  try {
    await rpc.sendTransaction(wireBase64 as Base64EncodedWireTransaction, { encoding: 'base64', preflightCommitment: 'confirmed' }).send();
  } catch (e) {
    throw new Error(explainSendError(e));
  }
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const { value } = await rpc.getSignatureStatuses([sig]).send();
    const st = value[0];
    if (st?.err) throw new Error(`The transaction failed onchain: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === 'confirmed' || st?.confirmationStatus === 'finalized') return sig;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('The network did not confirm the transaction in time. It may still land; check the explorer in a minute.');
}

function explainSendError(e: unknown): string {
  // Kit's SolanaError puts the RPC's real reason in `cause` and program logs in `context.logs`.
  const err = e as { message?: string; cause?: { message?: string }; context?: { logs?: string[] } };
  const text = [err?.message, err?.cause?.message, ...(err?.context?.logs ?? [])].filter(Boolean).join(' | ');
  if (/prior credit|AccountNotFound|InsufficientFundsForFee|insufficient funds|may not be used to pay transaction fees/i.test(text)) {
    return `Your wallet has no ${CLUSTER} SOL to pay the network fee. Get some from faucet.solana.com, then try again.`;
  }
  if (/Blockhash not found|BlockhashNotFound/i.test(text)) return 'The transaction expired before it was sent. Please try again.';
  return `The network rejected the transaction: ${err?.cause?.message ?? err?.message ?? "unknown error"}`;
}

export function explorerTx(sig: string) {
  return `https://explorer.solana.com/tx/${sig}${CLUSTER === 'mainnet-beta' ? '' : `?cluster=${CLUSTER}`}`;
}
