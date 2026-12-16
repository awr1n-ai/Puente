import type { BucketInput, CreateBridgeInput } from '@/types';
import { isValidStellarAddress } from '@/lib/formatting/stellar';

export interface ValidationError {
  field: string;
  message: string;
}

export function validateBridgeInput(input: Partial<CreateBridgeInput>): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!input.recipient_address) {
    errors.push({ field: 'recipient_address', message: 'Recipient address is required' });
  } else if (!isValidStellarAddress(input.recipient_address)) {
    errors.push({ field: 'recipient_address', message: 'Invalid Stellar address' });
  }

  if (!input.amount || input.amount <= 0) {
    errors.push({ field: 'amount', message: 'Amount must be greater than 0' });
  } else if (input.amount > 100_000) {
    errors.push({ field: 'amount', message: 'Amount exceeds maximum of $100,000 USDC' });
  }

  return errors;
}

export function validateBuckets(
  buckets: BucketInput[],
  totalAmount: number
): ValidationError[] {
  const errors: ValidationError[] = [];

  if (buckets.length < 2) {
    errors.push({ field: 'buckets', message: 'At least 2 buckets are required' });
  }
  if (buckets.length > 4) {
    errors.push({ field: 'buckets', message: 'Maximum 4 buckets allowed' });
  }

  const sum = buckets.reduce((acc, b) => acc + (b.allocated_amount ?? 0), 0);
  if (Math.abs(sum - totalAmount) > 0.01) {
    errors.push({
      field: 'buckets',
      message: `Bucket allocations ($${sum.toFixed(2)}) must equal total amount ($${totalAmount.toFixed(2)})`,
    });
  }

  buckets.forEach((b, i) => {
    if (!b.name?.trim()) {
      errors.push({ field: `buckets.${i}.name`, message: 'Bucket name is required' });
    }
    if (!b.allocated_amount || b.allocated_amount <= 0) {
      errors.push({ field: `buckets.${i}.amount`, message: 'Bucket amount must be > 0' });
    }
    if (b.rule === 'MerchantLocked' && (!b.merchants || b.merchants.length === 0)) {
      errors.push({
        field: `buckets.${i}.merchants`,
        message: 'MerchantLocked buckets require at least one approved merchant address',
      });
    }
  });

  return errors;
}
