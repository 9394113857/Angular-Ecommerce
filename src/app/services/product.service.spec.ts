import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ProductService } from './product.service';

describe('ProductService', () => {
  let service: ProductService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProductService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('matches plural laptop searches to singular laptop product names', (done) => {
    spyOn(service, 'getProductList').and.returnValue(of([
      { id: 1, name: 'Gaming Laptop Pro', price: 75000, category: 'Electronics', variants: [] },
      { id: 2, name: 'Laptop', price: 55000, category: null, variants: [] },
      { id: 3, name: 'Item-21', price: 21000, category: 'Smart Phones', variants: [] }
    ]));

    service.searchProducts('laptops').subscribe(products => {
      expect(products.map(product => product.id)).toEqual([1, 2]);
      done();
    });
  });

  it('matches multiple query words and plural category terms', (done) => {
    spyOn(service, 'getProductList').and.returnValue(of([
      { id: 1, name: 'Gaming Laptop Pro', price: 75000, category: 'Electronics', variants: [] },
      { id: 2, name: 'Laptop', price: 55000, category: null, variants: [] },
      { id: 3, name: 'Item-21', price: 21000, category: 'Smart Phones', variants: [] }
    ]));

    service.searchProducts('smart phones').subscribe(products => {
      expect(products.map(product => product.id)).toEqual([3]);
      done();
    });
  });

  it('returns no products when every query word does not match', (done) => {
    spyOn(service, 'getProductList').and.returnValue(of([
      { id: 1, name: 'Gaming Laptop Pro', price: 75000, category: 'Electronics', variants: [] }
    ]));

    service.searchProducts('gaming tablet').subscribe(products => {
      expect(products).toEqual([]);
      done();
    });
  });
});
