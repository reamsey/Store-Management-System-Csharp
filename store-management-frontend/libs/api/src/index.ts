import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ModuleHealth, ProductDto, CashierShiftDto } from '@store/models';

export const API_GATEWAY_BASE_URL = 'http://localhost:5000/api/v1';

@Injectable({ providedIn: 'root' })
export class StoreApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = API_GATEWAY_BASE_URL;

  getApiHealth(): Observable<ModuleHealth> {
    return this.http.get<ModuleHealth>(`${this.baseUrl}/health`);
  }

  getModuleHealth(modulePath: 'identity' | 'business' | 'products' | 'inventory' | 'purchases' | 'sales'): Observable<ModuleHealth> {
    return this.http.get<ModuleHealth>(`${this.baseUrl}/${modulePath}/health`);
  }

  getProducts(businessId?: string): Observable<ProductDto[]> {
    let params = new HttpParams();
    if (businessId) params = params.set('businessId', businessId);
    return this.http.get<ProductDto[]>(`${this.baseUrl}/products`, { params });
  }

  findProductByBarcode(businessId: string, barcode: string): Observable<ProductDto> {
    const params = new HttpParams().set('businessId', businessId);
    return this.http.get<ProductDto>(`${this.baseUrl}/products/by-barcode/${encodeURIComponent(barcode)}`, { params });
  }

  getOpenShifts(branchId?: string): Observable<CashierShiftDto[]> {
    let params = new HttpParams().set('status', '1');
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<CashierShiftDto[]>(`${this.baseUrl}/sales/shifts`, { params });
  }

  getAllShifts(branchId?: string): Observable<CashierShiftDto[]> {
    let params = new HttpParams();
    if (branchId) params = params.set('branchId', branchId);
    return this.http.get<CashierShiftDto[]>(`${this.baseUrl}/sales/shifts`, { params });
  }

  openShift(payload: {
    businessId: string;
    branchId: string;
    cashierUserId: string;
    openingFloat: number;
    drawerCode: string;
  }): Observable<CashierShiftDto> {
    return this.http.post<CashierShiftDto>(`${this.baseUrl}/sales/shifts/open`, payload);
  }

  closeShift(shiftId: string, countedClosingCash: number): Observable<CashierShiftDto> {
    return this.http.post<CashierShiftDto>(`${this.baseUrl}/sales/shifts/${encodeURIComponent(shiftId)}/close`, {
      countedClosingCash,
    });
  }

  completeSale(payload: unknown): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/sales`, payload);
  }
}
