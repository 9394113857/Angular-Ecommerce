import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';
import { Title } from '@angular/platform-browser';

import { SearchComponent } from './search.component';
import { ProductService } from '../services/product.service';

describe('SearchComponent', () => {
  let component: SearchComponent;
  let fixture: ComponentFixture<SearchComponent>;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let productService: jasmine.SpyObj<ProductService>;

  beforeEach(() => {
    queryParams = new BehaviorSubject(convertToParamMap({ q: 'laptops' }));
    productService = jasmine.createSpyObj<ProductService>('ProductService', ['searchProducts']);
    productService.searchProducts.and.returnValue(of([
      { id: 7, name: 'Laptop Pro', price: 55000, variants: [] }
    ]));

    TestBed.configureTestingModule({
      declarations: [SearchComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams.asObservable() } },
        { provide: ProductService, useValue: productService },
        Title
      ],
      schemas: [NO_ERRORS_SCHEMA]
    });

    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads matching product results using the query parameter', () => {
    fixture.detectChanges();

    expect(productService.searchProducts).toHaveBeenCalledWith('laptops');
    expect(component.productData.length).toBe(1);
    expect(component.productData[0].id).toBe(7);
    expect(component.noDataFoundMessage).toBe('');
  });

  it('decodes an HTML-encoded space and trims the search term', () => {
    queryParams.next(convertToParamMap({ q: 'laptops &#x20;' }));
    fixture.detectChanges();

    expect(productService.searchProducts).toHaveBeenCalledWith('laptops');
    expect(component.paramsQue).toBe('laptops');
  });
});
