import { Page } from './customer.model';

export interface Product {
  publicId: string;
  code: string;
  description: string;
  unitOfMeasure: string;
  unitPrice: number;
  currency: string;
  igvAffectationType: string;
  icbperTaxable: boolean;
  sunatProductCode: string | null;
  active: boolean;
  /** En cuántos comprobantes vigentes se vendió. */
  sales?: number;
  /** Última venta (hora de Perú). */
  lastSale?: string | null;
}

export interface ProductData {
  code: string;
  description: string;
  unitOfMeasure: string;
  unitPrice: number;
  currency: string;
  igvAffectationType: string;
  icbperTaxable: boolean;
  sunatProductCode: string | null;
}

export type ProductPage = Page<Product>;
