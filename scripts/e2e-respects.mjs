// End-to-end devnet check of the Pay Respects blink, the way a wallet would run it:
// POST the action, sign the returned transaction, send it, then call the next-action callback.
// Uses a throwaway keypair funded from the devnet faucet. Run from web/:
//   node ../scripts/e2e-respects.mjs http://localhost:3047 <mint>
import {
  createKeyPairSignerFromBytes, createSolanaRpc, getBase64Encoder, getTransactionDecoder,
  signTransaction, getBase64EncodedWireTransaction, getSignatureFromTransaction, lamports,
  generateKeyPairSigner,
} from '@solana/kit';

const [, , base = 'http://localhost:3047', mint = '2nE8TzJCghFgFAo96vwKvPCZeUEasykadPwwsdgxpump'] = process.argv;
const rpc = createSolanaRpc('https://api.devnet.solana.com');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const signer = await generateKeyPairSigner();
console.log('test wallet', signer.address);
await rpc.requestAirdrop(signer.address, lamports(10_000_000n), { commitment: 'confirmed' }).send();
for (let i = 0; i < 30; i++) {
  const { value } = await rpc.getBalance(signer.address).send();
  if (value > 0n) { console.log('funded', value, 'lamports'); break; }
  await sleep(1000);
}

const post = await fetch(`${base}/api/actions/grave/${mint}/respects?symbol=test`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: signer.address }),
}).then((r) => r.json());
if (!post.transaction) throw new Error(JSON.stringify(post));

const tx = getTransactionDecoder().decode(getBase64Encoder().encode(post.transaction));
const signed = await signTransaction([signer.keyPair], tx);
const sig = getSignatureFromTransaction(signed);
await rpc.sendTransaction(getBase64EncodedWireTransaction(signed), { encoding: 'base64' }).send();
console.log('sent', sig);
for (let i = 0; i < 40; i++) {
  const { value } = await rpc.getSignatureStatuses([sig]).send();
  const st = value[0];
  if (st?.confirmationStatus === 'confirmed' || st?.confirmationStatus === 'finalized') { console.log('confirmed, err =', st.err); break; }
  await sleep(1000);
}

const next = await fetch(`${base}${post.links.next.href}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: signer.address, signature: sig }),
}).then((r) => r.json());
console.log('next action:', next.type, '|', next.title, '|', next.description);
void createKeyPairSignerFromBytes;
