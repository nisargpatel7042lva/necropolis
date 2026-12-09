// Attribution for Coingecko data, per https://brand.coingecko.com/resources/attribution-guide:
// an approved phrase with a link, placed next to the data it credits. Our market data is
// onchain data from the Coingecko API, so the phrase is "Powered by Coingecko API".
export const CG_API_URL = 'https://www.coingecko.com/en/api?utm_source=necropolis&utm_medium=referral';
export const CG_CREDIT = 'Powered by Coingecko API';

export default function CoingeckoCredit({ className = '', prefix }: { className?: string; prefix?: string }) {
  return (
    <p className={`text-xs text-zinc-500 ${className}`}>
      {prefix}
      <a href={CG_API_URL} target="_blank" rel="noreferrer" className="underline decoration-zinc-700 underline-offset-2 transition-colors hover:text-zinc-300 hover:decoration-zinc-400">
        {CG_CREDIT}
      </a>
    </p>
  );
}
