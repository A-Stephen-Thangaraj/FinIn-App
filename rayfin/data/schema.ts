import { entity, anonymous, authenticated, uuid, text, int, decimal, boolean, date } from '@microsoft/rayfin-core';

@entity('app_model_roles')
@anonymous('*')
@authenticated('*')
export class ModelRole {
  @uuid() id!: string;
  @text({ max: 32 }) code!: string;
  @text({ max: 100 }) name!: string;
  @text({ max: 20 }) category!: string;
  @text({ max: 20 }) scope!: string;
  @text({ max: 2000 }) modulesJson!: string;
  @boolean() isDefault!: boolean;
}

@entity('app__UserRole')
@anonymous('*')
@authenticated('*')
export class UserRole {
  @uuid() id!: string;
  @int() userId!: number;
  @text({ max: 200 }) userPrincipalName!: string;
  @text({ max: 200 }) displayName!: string;
  @text({ max: 32 }) roleCode!: string;
  @text({ max: 100 }) roleName!: string;
  @text({ optional: true, max: 32 }) traderCode?: string;
  @boolean() isActive!: boolean;
}

@entity('ims__DimPortfolio')
@anonymous('*')
@authenticated('*')
export class DimPortfolio {
  @uuid() id!: string;
  @int() portfolioKey!: number;
  @text({ max: 32 }) portfolioCode!: string;
  @text({ max: 200 }) longName!: string;
  @text({ max: 50 }) portfolioType!: string;
  @text({ optional: true, max: 100 }) strategyName?: string;
  @text({ optional: true, max: 100 }) benchmarkName?: string;
  @boolean() isActive!: boolean;
}

@entity('ims__FactAUM')
@anonymous('*')
@authenticated('*')
export class FactAUM {
  @uuid() id!: string;
  @text({ max: 32 }) portfolioCode!: string;
  @date() effectiveDate!: Date;
  @decimal() totalAum!: number;
  @decimal() securityAum!: number;
  @decimal() cashAum!: number;
  @decimal() flowsIn!: number;
  @decimal() flowsOut!: number;
  @decimal() fees!: number;
}

@entity('ims__FactAUM_Performance')
@anonymous('*')
@authenticated('*')
export class FactAUMPerformance {
  @uuid() id!: string;
  @int() portfolioKey!: number;
  @decimal({ optional: true }) netMtd?: number;
  @decimal({ optional: true }) netQtd?: number;
  @decimal({ optional: true }) netYtd?: number;
  @decimal({ optional: true }) net1Month?: number;
  @decimal({ optional: true }) net12Month?: number;
}

@entity('ims__FactPosition')
@anonymous('*')
@authenticated('*')
export class FactPosition {
  @uuid() id!: string;
  @int() portfolioKey!: number;
  @int() securityKey!: number;
  @date() asOfDate!: Date;
  @decimal() quantity!: number;
  @decimal() marketValue!: number;
  @decimal() bookValue!: number;
}

@entity('ims__FactCash_Balances')
@anonymous('*')
@authenticated('*')
export class FactCashBalances {
  @uuid() id!: string;
  @int() portfolioKey!: number;
  @date() asOfDate!: Date;
  @text({ max: 64 }) cashAccountType!: string;
  @decimal() closingBalance!: number;
  @decimal() availableCashBalance!: number;
}

@entity('ims__FactBilling_Invoice')
@anonymous('*')
@authenticated('*')
export class FactBillingInvoice {
  @uuid() id!: string;
  @text({ max: 32 }) portfolioCode!: string;
  @text({ max: 64 }) invoiceNumber!: string;
  @date() invoiceDate!: Date;
  @text({ max: 100 }) feeComponent!: string;
  @decimal() feePerComponent!: number;
  @decimal() invoiceAmount!: number;
  @text({ max: 32 }) invoiceStatus!: string;
}

@entity('app_audit_log')
@anonymous('*')
@authenticated('*')
export class AuditLog {
  @uuid() id!: string;
  @date() ts!: Date;
  @text({ max: 200 }) userEmail!: string;
  @text({ max: 64 }) event!: string;
  @text({ max: 256 }) resource!: string;
  @text({ max: 32 }) outcome!: string;
  @text({ optional: true, max: 1000 }) detail?: string;
}

@entity('app_scenarios')
@anonymous('*')
@authenticated('*')
export class Scenario {
  @uuid() id!: string;
  @int() userId!: number;
  @text({ max: 120 }) name!: string;
  @text({ max: 32 }) portfolioCode!: string;
  @text({ max: 4000 }) paramsJson!: string;
  @text({ max: 4000 }) resultJson!: string;
  @date() createdAt!: Date;
}

@entity('app_watchlist')
@anonymous('*')
@authenticated('*')
export class Watchlist {
  @uuid() id!: string;
  @int() userId!: number;
  @text({ max: 32 }) portfolioCode!: string;
}
