'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useWallet } from '@/lib/wallet/provider';
import { requestQuote, createOrder } from '@/lib/api/gaian';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { formatUSDC } from '@/lib/formatting/currency';
import {
  ScanLine,
  Camera,
  CameraOff,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Keyboard,
} from 'lucide-react';
import type { GaianQuote, GaianOrder } from '@/types';

type ScanState =
  | 'idle'
  | 'requesting'
  | 'scanning'
  | 'denied'
  | 'parsed'
  | 'quoting'
  | 'confirming'
  | 'submitting'
  | 'success'
  | 'error';

interface ParsedQR {
  merchant_address: string | null;
  merchant_name: string | null;
  amount: string | null;
  currency: string | null;
  raw: string;
}

function parseQrPayload(raw: string): ParsedQR {
  // Try GAIAN://PAY? format first
  if (raw.startsWith('GAIAN://PAY?') || raw.startsWith('gaian://pay?')) {
    const params = new URLSearchParams(raw.split('?')[1]);
    return {
      merchant_address: params.get('address'),
      merchant_name: params.get('name'),
      amount: params.get('amount'),
      currency: params.get('currency'),
      raw,
    };
  }
  // Try Stellar G... address
  if (/^G[A-Z2-7]{55}$/.test(raw.trim())) {
    return {
      merchant_address: raw.trim(),
      merchant_name: null,
      amount: null,
      currency: null,
      raw,
    };
  }
  // JSON
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    return {
      merchant_address: (j.address ?? j.wallet ?? j.destination ?? null) as string | null,
      merchant_name: (j.name ?? j.merchant ?? null) as string | null,
      amount: j.amount != null ? String(j.amount) : null,
      currency: (j.currency ?? j.asset ?? null) as string | null,
      raw,
    };
  } catch {
    return { merchant_address: null, merchant_name: null, amount: null, currency: null, raw };
  }
}

export default function ScanPage() {
  const { connected, connect } = useWallet();
  const [state, setState] = useState<ScanState>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [parsed, setParsed] = useState<ParsedQR | null>(null);
  const [amount, setAmount] = useState('');
  const [currency] = useState('INR');
  const [quote, setQuote] = useState<GaianQuote | null>(null);
  const [order, setOrder] = useState<GaianOrder | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  async function startCamera() {
    setState('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setState('scanning');
      scanLoop();
    } catch {
      setState('denied');
    }
  }

  function scanLoop() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    function tick() {
      if (!video || !canvas || !ctx || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);

      // Try BarcodeDetector (Chrome/Edge)
      if ('BarcodeDetector' in window) {
        // @ts-expect-error BarcodeDetector is not in lib.dom yet
        const detector = new BarcodeDetector({ formats: ['qr_code'] });
        // @ts-expect-error
        detector.detect(canvas).then((barcodes) => {
          if (barcodes.length > 0) {
            handleQrResult(barcodes[0].rawValue as string);
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        }).catch(() => {
          rafRef.current = requestAnimationFrame(tick);
        });
        return;
      }

      // Fallback: jsQR
      import('jsqr').then(({ default: jsQR }) => {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(imageData.data, canvas.width, canvas.height);
        if (result) {
          handleQrResult(result.data);
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      }).catch(() => {
        rafRef.current = requestAnimationFrame(tick);
      });
    }

    rafRef.current = requestAnimationFrame(tick);
  }

  function handleQrResult(raw: string) {
    stopCamera();
    const p = parseQrPayload(raw);
    setParsed(p);
    if (p.amount) setAmount(p.amount);
    setState('parsed');
  }

  function handleManualSubmit() {
    if (!manualInput.trim()) return;
    handleQrResult(manualInput.trim());
  }

  async function handleGetQuote() {
    if (!parsed) return;
    setState('quoting');
    try {
      const res = await requestQuote({
        amount: parseFloat(amount) || 1,
        currency,
        recipient_address: parsed.merchant_address,
      });
      setQuote(res.quote);
      setState('confirming');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Quote failed');
      setState('error');
    }
  }

  async function handlePay() {
    if (!quote || !parsed) return;
    setSubmitting(true);
    try {
      const res = await createOrder({
        quote_id: quote.quote_id,
        amount: quote.amount,
        currency: quote.currency,
        recipient_address: parsed.merchant_address,
      });
      setOrder(res.order);
      setState('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment failed');
      setState('error');
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    stopCamera();
    setState('idle');
    setParsed(null);
    setQuote(null);
    setOrder(null);
    setAmount('');
    setErrorMsg('');
    setManualInput('');
  }

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] px-6 text-center">
        <ScanLine className="h-10 w-10 text-blue-400 mb-4" />
        <h2 className="text-lg font-bold text-white mb-2">Connect to pay</h2>
        <p className="text-sm text-slate-400 mb-6">Connect your wallet to scan QR codes and make payments.</p>
        <Button onClick={connect}>Connect Wallet</Button>
      </div>
    );
  }

  return (
    <div className="px-4 py-6">
      <h1 className="text-xl font-bold text-white mb-1">Scan & Pay</h1>
      <p className="text-sm text-slate-500 mb-6">Scan a merchant QR code to pay from your buckets.</p>

      {/* Idle */}
      {state === 'idle' && (
        <div className="space-y-4">
          <button
            onClick={startCamera}
            className="w-full flex flex-col items-center justify-center gap-3 py-16 rounded-2xl border-2 border-dashed border-white/[0.15] bg-white/[0.02] hover:border-blue-500/50 hover:bg-blue-500/5 transition-all"
          >
            <Camera className="h-10 w-10 text-blue-400" />
            <div className="text-center">
              <p className="text-sm font-semibold text-white">Open Camera</p>
              <p className="text-xs text-slate-500 mt-0.5">Point at a QR code to pay</p>
            </div>
          </button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/[0.07]" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-navy-900 px-3 text-xs text-slate-500">or enter manually</span>
            </div>
          </div>

          <div className="flex gap-2">
            <Input
              placeholder="Stellar address or QR data"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              leftElement={<Keyboard className="h-4 w-4" />}
            />
            <Button onClick={handleManualSubmit} disabled={!manualInput.trim()}>
              Go
            </Button>
          </div>
        </div>
      )}

      {/* Requesting camera */}
      {state === 'requesting' && (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <div className="h-10 w-10 rounded-full border-2 border-blue-500/30 border-t-blue-500 animate-spin" />
          <p className="text-sm text-slate-400">Requesting camera access…</p>
        </div>
      )}

      {/* Camera denied */}
      {state === 'denied' && (
        <div className="text-center py-12">
          <CameraOff className="h-10 w-10 text-red-400 mx-auto mb-4" />
          <p className="font-semibold text-white mb-1">Camera access denied</p>
          <p className="text-sm text-slate-500 mb-4">Enable camera permission in your browser settings, or enter the QR data manually.</p>
          <Button variant="secondary" onClick={() => { setState('idle'); setManualMode(true); }}>
            Enter manually
          </Button>
        </div>
      )}

      {/* Scanning */}
      {state === 'scanning' && (
        <div className="relative">
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-square">
            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
            {/* Scan overlay */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative h-48 w-48">
                {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => (
                  <div
                    key={corner}
                    className={`absolute h-8 w-8 border-blue-400 border-2 ${
                      corner.includes('top') ? 'top-0' : 'bottom-0'
                    } ${
                      corner.includes('left') ? 'left-0' : 'right-0'
                    } ${
                      corner.includes('top-left') ? 'border-b-0 border-r-0' :
                      corner.includes('top-right') ? 'border-b-0 border-l-0' :
                      corner.includes('bottom-left') ? 'border-t-0 border-r-0' :
                      'border-t-0 border-l-0'
                    }`}
                  />
                ))}
                <div className="absolute inset-x-0 top-1/2 h-0.5 bg-blue-400/60 animate-pulse" />
              </div>
            </div>
          </div>
          <Button variant="ghost" className="w-full mt-4" onClick={reset}>
            Cancel
          </Button>
        </div>
      )}

      {/* Parsed — show merchant info and amount entry */}
      {state === 'parsed' && parsed && (
        <div className="space-y-4 animate-fade-in">
          <div className="rounded-2xl border border-white/[0.1] bg-surface-1 p-5">
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">Merchant</p>
            {parsed.merchant_name && (
              <p className="text-lg font-semibold text-white mb-1">{parsed.merchant_name}</p>
            )}
            {parsed.merchant_address ? (
              <p className="text-xs font-mono text-slate-400 break-all">{parsed.merchant_address}</p>
            ) : (
              <div className="flex items-center gap-2 text-sm text-amber-400">
                <AlertCircle className="h-4 w-4" />
                No merchant address found in QR
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">
              Amount (USDC)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">$</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-8 pr-16 py-4 rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-blue-500/60 text-white text-2xl font-bold placeholder:text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500/20"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-500">USDC</span>
            </div>
          </div>

          <div className="flex gap-3">
            <Button variant="ghost" onClick={reset} className="flex-1">Cancel</Button>
            <Button
              className="flex-1"
              onClick={handleGetQuote}
              disabled={!amount || parseFloat(amount) <= 0 || !parsed.merchant_address}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Get Quote
            </Button>
          </div>
        </div>
      )}

      {/* Quoting */}
      {state === 'quoting' && (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <div className="h-10 w-10 rounded-full border-2 border-blue-500/30 border-t-blue-500 animate-spin" />
          <p className="text-sm text-slate-400">Getting payment quote…</p>
        </div>
      )}

      {/* Confirming */}
      {state === 'confirming' && quote && parsed && (
        <div className="space-y-4 animate-fade-in">
          <div className="rounded-2xl border border-white/[0.1] bg-surface-1 p-6">
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-4">Payment summary</p>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Amount</span>
                <span className="font-bold text-white">{formatUSDC(quote.amount)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Exchange rate</span>
                <span className="text-white">1 USDC ≈ {quote.currency}</span>
              </div>
              {quote.estimated_converted_amount > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">You receive</span>
                  <span className="text-emerald-400 font-semibold">
                    {quote.estimated_converted_amount.toFixed(2)} {quote.currency}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.07]">
                <span className="text-slate-500">Quote source</span>
                <Badge variant="info">sandbox-fallback</Badge>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button variant="ghost" onClick={reset} className="flex-1">Cancel</Button>
            <Button className="flex-1" onClick={handlePay} loading={submitting}>
              Confirm Payment
            </Button>
          </div>
        </div>
      )}

      {/* Success */}
      {state === 'success' && order && (
        <div className="text-center py-12 animate-fade-in">
          <div className="h-16 w-16 rounded-2xl bg-emerald-500/15 flex items-center justify-center mx-auto mb-5">
            <CheckCircle className="h-8 w-8 text-emerald-400" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Payment submitted</h2>
          <p className="text-sm text-slate-400 mb-1">Order ID: <span className="font-mono text-slate-300">{order.order_id}</span></p>
          <p className="text-xs text-slate-500 mb-1">Status: {order.status}</p>
          <div className="mt-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 mx-auto max-w-xs">
            This is a sandbox order. No real funds moved on-chain.
          </div>
          <Button className="mt-6" onClick={reset}>
            Make another payment
          </Button>
        </div>
      )}

      {/* Error */}
      {state === 'error' && (
        <div className="text-center py-12">
          <AlertCircle className="h-10 w-10 text-red-400 mx-auto mb-4" />
          <p className="font-semibold text-white mb-1">Payment failed</p>
          <p className="text-sm text-slate-400 mb-4">{errorMsg}</p>
          <Button variant="secondary" onClick={reset}>Try again</Button>
        </div>
      )}
    </div>
  );
}
