// Transient router info. Back and reload should never reopen a new holding.
export class SavingsDestinationRequest {
  constructor(readonly monthEnd: string) {}
}
