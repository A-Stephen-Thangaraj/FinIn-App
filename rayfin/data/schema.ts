import { entity, uuid, text, number, boolean, date } from '@microsoft/rayfin-core';

@entity({ table: 'app_model_roles' })
export class ModelRole {
  @uuid() id!: string;
  @text({ max: 32 }) code!: string;
  @text({ max: 100 }) name!: string;
  @text({ max: 20 }) category!: string; // 'fabric' | 'finin'
  @text({ max: 20 }) scope!: string;    // 'workspace' | 'firm-wide' | 'portfolio' | 'book'
  @text({ max: 2000 }) modulesJson!: string;
  @boolean() isDefault!: boolean;
}

@entity({ table: 'app__UserRole' })
export class UserRole {
  @uuid() id!: string;
  @number() userId!: number;
  @text({ max: 200 }) userPrincipalName!: string;
  @text({ max: 200 }) displayName!: string;
  @text({ max: 32 }) roleCode!: string;
  @text({ max: 100 }) roleName!: string;
  @text({ optional: true, max: 32 }) traderCode?: string;
  @boolean() isActive!: boolean;
}

@entity({ table: 'ims__DimPortfolio' })
export class DimPortfolio {
  @uuid() id!: string;
  @number() portfolioKey!: number;
  @text({ max: 32 }) portfolioCode!: string;
  @text({ max: 200 }) longName!: string;
  @text({ max: 50 }) portfolioType!: string;
  @text({ optional: true, max: 100 }) strategyName?: string;
  @text({ optional: true, max: 100 }) benchmarkName?: string;
  @boolean() isActive!: boolean;
}

@entity({ table: 'ims__FactAUM' })
export class FactAUM {
  @uuid() id!: string;
  @text({ max: 32 }) portfolioCode!: string;
  @date() effectiveDate!: Date;
  @number() totalAum!: number;
  @number() securityAum!: number;
  @number() cashAum!: number;
  @number() flowsIn!: number;
  @number() flowsOut!: number;
  @number() fees!: number;
}

@entity({ table: 'ims__FactAUM_Performance' })
export class FactAUMPerformance {
  @uuid() id!: string;
  @number() portfolioKey!: number;
  @number({ optional: true }) netMtd?: number;
  @number({ optional: true }) netQtd?: number;
  @number({ optional: true }) netYtd?: number;
  @number({ optional: true }) net1Month?: number;
  @number({ optional: true }) net12Month?: number;
}

@entity({ table: 'ims__FactPosition' })
export class FactPosition {
  @uuid() id!: string;
  @number() portfolioKey!: number;
  @number() securityKey!: number;
  @date() asOfDate!: Date;
  @number() quantity!: number;
  @number() marketValue!: number;
  @number() bookValue!: number;
}

@entity({ table: 'ims__FactCash_Balances' })
export class FactCashBalances {
  @uuid() id!: string;
  @number() portfolioKey!: number;
  @date() asOfDate!: Date;
  @text({ max: 64 }) cashAccountType!: string;
  @number() closingBalance!: number;
  @number() availableCashBalance!: number;
}

@entity({ table: 'ims__FactBilling_Invoice' })
export class FactBillingInvoice {
  @uuid() id!: string;
  @text({ max: 32 }) portfolioCode!: string;
  @text({ max: 64 }) invoiceNumber!: string;
  @date() invoiceDate!: Date;
  @text({ max: 100 }) feeComponent!: string;
  @number() feePerComponent!: number;
  @number() invoiceAmount!: number;
  @text({ max: 32 }) invoiceStatus!: string;
}

@entity({ table: 'app_audit_log' })
export class AuditLog {
  @uuid() id!: string;
  @date() ts!: Date;
  @text({ max: 200 }) userEmail!: string;
  @text({ max: 64 }) event!: string;
  @text({ max: 256 }) resource!: string;
  @text({ max: 32 }) outcome!: string;
  @text({ optional: true, max: 1000 }) detail?: string;
}

@entity({ table: 'app_scenarios' })
export class Scenario {
  @uuid() id!: string;
  @number() userId!: number;
  @text({ max: 120 }) name!: string;
  @text({ max: 32 }) portfolioCode!: string;
  @text({ max: 4000 }) paramsJson!: string;
  @text({ max: 4000 }) resultJson!: string;
  @date() createdAt!: Date;
}

@entity({ table: 'app_watchlist' })
export class Watchlist {
  @uuid() id!: string;
  @number() userId!: number;
  @text({ max: 32 }) portfolioCode!: string;
}
