'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { Box, Button, Typography } from '@mui/material';

const PaymentForm = dynamic(() => import('../checkout/[slug]/PaymentForm'), { ssr: false });
const SuccessExperience = dynamic(() => import('../checkout/[slug]/SuccessExperience'), { ssr: false });

interface ExtraOfferConfig {
  enabled: boolean;
  slug: string;
  pageTitle: string;
  introText: string;
  longDescription: string;
  imageURL: string;
  imageURL2: string;
  imageURL3: string;
  externalLink: string;
  externalLinkLabel: string;
  voucherType: 'wert' | 'dienstleistung';
  voucherTitle: string;
  voucherDescription: string;
  voucherAmount: number;
}

export interface ExtraCheckoutData {
  userId: string;
  unternehmensname: string;
  slug: string;
  website: string;
  bildURL: string;
  gutscheinURL: string;
  StripeAccountId: string;
  Provision: number;
  designConfig?: {
    betrag: { x: number; y: number; size: number; width?: number; color?: string };
    code: { x: number; y: number; size: number; width?: number; color?: string };
  };
  extraOffer: ExtraOfferConfig;
}

type Props = {
  extraSlug: string;
  returnPath: string;
  search: string;
  initialData: ExtraCheckoutData;
};

const URL_REGEX = /https?:\/\/[^\s<]+/g;
const TRAILING_URL_PUNCTUATION_REGEX = /[.,;:!?)]*$/;

function renderTextWithLinks(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/\n/).map((line, lineIndex) => {
    const parts: Array<{ text: string; href?: string }> = [];
    let lastIndex = 0;

    Array.from(line.matchAll(URL_REGEX)).forEach((match) => {
      const rawUrl = match[0];
      const matchIndex = match.index || 0;
      const trailingPunctuation = rawUrl.match(TRAILING_URL_PUNCTUATION_REGEX)?.[0] || '';
      const href = rawUrl.slice(0, rawUrl.length - trailingPunctuation.length);
      if (matchIndex > lastIndex) parts.push({ text: line.slice(lastIndex, matchIndex) });
      if (href) parts.push({ text: href, href });
      if (trailingPunctuation) parts.push({ text: trailingPunctuation });
      lastIndex = matchIndex + rawUrl.length;
    });

    if (lastIndex < line.length) parts.push({ text: line.slice(lastIndex) });
    if (parts.length === 0) parts.push({ text: line });

    return (
      <span key={`${keyPrefix}-line-${lineIndex}`}>
        {parts.map((part, partIndex) => part.href ? (
          <Box key={`${keyPrefix}-${lineIndex}-${partIndex}`} component="a" href={part.href} target="_blank" rel="noopener noreferrer" sx={{ color: '#1d4ed8 !important', display: 'inline', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '2px', wordBreak: 'break-word', '&:visited': { color: '#1d4ed8' }, '&:hover': { color: '#1e40af' } }}>
            {part.text}
          </Box>
        ) : <span key={`${keyPrefix}-${lineIndex}-${partIndex}`}>{part.text}</span>)}
        {lineIndex < text.split(/\n/).length - 1 ? <br /> : null}
      </span>
    );
  });
}

export default function ExtraCheckoutExperience({ extraSlug, returnPath, search, initialData: data }: Props) {
  const routeParams = new URLSearchParams(search);
  const redirectedPaymentIntentId = routeParams.get('payment_intent') || '';
  const redirectSucceeded = routeParams.get('redirect_status') === 'succeeded' && Boolean(redirectedPaymentIntentId);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(redirectSucceeded);
  const [purchasedAmount, setPurchasedAmount] = useState(0);
  const [paymentIntentId, setPaymentIntentId] = useState(redirectedPaymentIntentId);
  const activePaymentIntentId = paymentIntentId || redirectedPaymentIntentId;
  const isSuccess = showSuccess || redirectSucceeded;
  const hitTrackedRef = useRef(false);
  const voucherAmount = Number(data.extraOffer.voucherAmount || 0);

  useEffect(() => {
    if (!new URLSearchParams(search).has('success') && data.userId && !hitTrackedRef.current) {
      hitTrackedRef.current = true;
      void import('../checkout/lib/recordWebsiteHit')
        .then(({ recordWebsiteHit }) => recordWebsiteHit(data.userId))
        .catch((trackingError) => console.error('Extra-Seitenaufruf konnte nicht gespeichert werden:', trackingError));
    }
  }, [data.userId, search]);

  const primaryImageURL = data.extraOffer.imageURL || data.bildURL;
  const collageImageURLs = [primaryImageURL, data.extraOffer.imageURL2, data.extraOffer.imageURL3].filter(Boolean);
  const voucherTitle = !data.extraOffer.voucherTitle || data.extraOffer.voucherTitle.trim().toLowerCase() === 'extra gutschein'
    ? 'Gutschein'
    : data.extraOffer.voucherTitle;
  return (
    <Box sx={{ minHeight: '100vh', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: { xs: 'column', md: 'row' }, bgcolor: '#f7f7f5' }}>
      <Box component="a" href="/" aria-label="GutscheinFabrik Startseite" sx={{ position: 'absolute', top: '1rem', left: '3%', display: 'flex', alignItems: 'center', cursor: 'pointer', zIndex: 10, textDecoration: 'none', color: 'inherit' }}>
        <Image src="/logo.png" alt="" width={60} height={60} sizes="60px" loading="eager" />
        <Typography sx={{ ml: 2, fontSize: '1.2rem', fontWeight: 700, color: '#333' }}>GutscheinFabrik</Typography>
      </Box>

      <Box sx={{ width: { xs: '100%', md: '52%' }, display: 'flex', justifyContent: 'center', alignItems: 'center', p: { xs: 3, md: 8 }, zIndex: 2 }}>
        <Box sx={{ maxWidth: 560, width: '100%', textAlign: { xs: 'center', md: 'left' }, mt: { xs: 10, md: 5 } }}>
          {isSuccess ? (
            <SuccessExperience
              paymentIntentId={activePaymentIntentId}
              initialVoucherTitle={voucherTitle}
              initialAmount={purchasedAmount}
            />
          ) : (
            <>
              <Typography component="h1" variant="h2" sx={{ fontWeight: 900, mb: 2.5, color: '#111827', lineHeight: 1.08, fontSize: { xs: '2rem', md: '3rem' }, letterSpacing: '-0.02em' }}>
                {data.extraOffer.pageTitle || 'Zusätzliches Angebot'}
              </Typography>
              {Boolean(data.extraOffer.introText) && <Typography variant="body1" sx={{ color: 'grey.700', mb: 3, lineHeight: 1.6 }}>{renderTextWithLinks(data.extraOffer.introText, 'extra-intro')}</Typography>}

              <Box sx={{ position: 'relative', p: { xs: 2.4, md: 2.8 }, borderRadius: 4, bgcolor: '#fff', color: '#1f2937', boxShadow: '0 8px 20px rgba(0, 0, 0, 0.07)', border: '1px solid #e5e7eb', overflow: 'hidden', mb: 3 }}>
                <Box sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, bgcolor: '#1d4ed8' }} />
                <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.8 }}>{voucherTitle}</Typography>
                {Boolean(data.extraOffer.voucherDescription) && <Typography variant="body2" sx={{ mb: 1.4, color: '#4b5563' }}>{renderTextWithLinks(data.extraOffer.voucherDescription, 'extra-voucher-description')}</Typography>}
                <Typography sx={{ fontSize: { xs: '2rem', md: '2.35rem' }, fontWeight: 900, lineHeight: 1.1, mb: 2.1, color: '#111827' }}>{voucherAmount} EUR</Typography>

                {!showPaymentForm && <Button variant="contained" onClick={() => setShowPaymentForm(true)} sx={{ borderRadius: 2, px: 3, py: 1.2, textTransform: 'none', fontWeight: 700, bgcolor: '#1d4ed8', boxShadow: '0 6px 14px rgba(29,78,216,0.2)', '&:hover': { bgcolor: '#1e40af' } }}>Gutschein kaufen</Button>}
              </Box>

              {showPaymentForm && (
                <PaymentForm
                  betrag={voucherAmount}
                  stripeAccountId={data.StripeAccountId}
                  slug={data.slug}
                  provision={data.Provision || 0.08}
                  purchaseType="extra"
                  voucherTitle={data.extraOffer.voucherTitle}
                  extraSlug={extraSlug}
                  returnUrl={returnPath}
                  onPaymentSuccess={(_amount, _email, intentId) => {
                    setPurchasedAmount(voucherAmount);
                    setPaymentIntentId(intentId);
                    setShowSuccess(true);
                  }}
                />
              )}

              {Boolean(data.extraOffer.longDescription) && <Typography variant="body2" sx={{ color: 'grey.700', mt: 0.5, mb: 2, lineHeight: 1.8 }}>{renderTextWithLinks(data.extraOffer.longDescription, 'extra-long-description')}</Typography>}
              {Boolean(data.extraOffer.externalLink) && <Button component="a" href={data.extraOffer.externalLink} target="_blank" rel="noopener noreferrer" variant="text" sx={{ textTransform: 'none', px: 0, py: 0.5, fontWeight: 600 }}>{data.extraOffer.externalLinkLabel || 'Mehr erfahren'}</Button>}
            </>
          )}
        </Box>
      </Box>

      <Box sx={{ width: { xs: '100%', md: '48%' }, position: { xs: 'relative', md: 'fixed' }, right: { md: 0 }, top: { md: 0 }, height: { xs: '52vh', md: '100vh' }, minHeight: { xs: 430, md: 0 }, bgcolor: '#ecebe7', display: 'flex', alignItems: 'center', justifyContent: 'center', p: { xs: 2, md: 3 }, zIndex: 1 }}>
        <Box sx={{ position: 'relative', width: '100%', height: { xs: '100%', md: '92%' }, borderRadius: { xs: 3, md: 0 }, overflow: { xs: 'hidden', md: 'visible' }, boxShadow: { xs: '0 20px 45px rgba(17, 24, 39, 0.15)', md: 'none' }, border: { xs: '1px solid rgba(255,255,255,0.55)', md: 'none' }, bgcolor: { xs: '#ecebe7', md: 'transparent' } }}>
          {collageImageURLs.length <= 1 ? (
            primaryImageURL && <Box component={Image} fill src={primaryImageURL} sizes="(max-width: 899px) 100vw, 48vw" alt={data.extraOffer.pageTitle || data.unternehmensname || 'Extra Angebot'} sx={{ objectFit: 'cover', objectPosition: { xs: 'center 20%', md: 'center' }, borderRadius: { xs: 0, md: 4 }, boxShadow: { xs: 'none', md: '0 24px 48px rgba(17,24,39,0.2)' } }} />
          ) : (
            <>
              <Box sx={{ display: { xs: 'block', md: 'none' }, position: 'absolute', inset: 0 }}>
                <Box component={Image} fill src={collageImageURLs[0]} sizes="100vw" alt={data.extraOffer.pageTitle || data.unternehmensname || 'Extra Angebot'} sx={{ objectFit: 'cover', objectPosition: 'center 20%' }} />
              </Box>
              <Box sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', inset: 0, p: 1 }}>
                <Box sx={{ position: 'relative', width: '100%', height: '100%' }}>
                  <Box sx={{ position: 'absolute', width: '67%', height: '78%', borderRadius: 4, top: '11%', left: '4%', boxShadow: '0 22px 42px rgba(17,24,39,0.22)', zIndex: 2, transform: 'rotate(-1.5deg)', border: '5px solid rgba(255,255,255,0.92)', overflow: 'hidden' }}><Image fill src={collageImageURLs[0]} sizes="32vw" alt={data.extraOffer.pageTitle || data.unternehmensname || 'Extra Angebot'} style={{ objectFit: 'cover' }} /></Box>
                  {collageImageURLs[1] && <Box sx={{ position: 'absolute', width: '43%', height: '43%', borderRadius: 4, top: '7%', right: '4%', boxShadow: '0 16px 32px rgba(17,24,39,0.16)', transform: 'rotate(1.5deg)', border: '5px solid rgba(255,255,255,0.9)', overflow: 'hidden' }}><Image fill src={collageImageURLs[1]} sizes="21vw" alt={`${data.extraOffer.pageTitle || data.unternehmensname || 'Extra Angebot'} 2`} style={{ objectFit: 'cover' }} /></Box>}
                  {collageImageURLs[2] && <Box sx={{ position: 'absolute', width: '39%', height: '38%', borderRadius: 4, bottom: '12%', right: '8%', boxShadow: '0 18px 34px rgba(17,24,39,0.2)', zIndex: 3, transform: 'rotate(2.5deg)', border: '5px solid rgba(255,255,255,0.92)', overflow: 'hidden' }}><Image fill src={collageImageURLs[2]} sizes="19vw" alt={`${data.extraOffer.pageTitle || data.unternehmensname || 'Extra Angebot'} 3`} style={{ objectFit: 'cover' }} /></Box>}
                </Box>
              </Box>
            </>
          )}
          <Box sx={{ position: 'absolute', inset: 0, display: { xs: 'block', md: 'none' }, background: 'linear-gradient(180deg, rgba(255,255,255,0.04) 15%, rgba(17,24,39,0.18) 100%)' }} />
        </Box>
      </Box>
    </Box>
  );
}