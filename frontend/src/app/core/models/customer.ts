/** Matches CustomerDto / SiteDto in backend/src/FieldForce.Core/Dtos/CustomerDtos.cs */
export interface Customer {
  id: number;
  name: string;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  notes: string | null;
  isActive: boolean;
  siteCount: number;
}

export interface Site {
  id: number;
  customerId: number;
  customerName: string;
  name: string;
  addressLine: string;
  city: string;
  latitude: number;
  longitude: number;
  accessNotes: string | null;
  isActive: boolean;
}

export interface SaveCustomerRequest {
  name: string;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  notes: string | null;
}

export interface SaveSiteRequest {
  customerId: number;
  name: string;
  addressLine: string;
  city: string;
  latitude: number;
  longitude: number;
  accessNotes: string | null;
}
