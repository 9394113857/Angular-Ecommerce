import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subject, takeUntil } from 'rxjs';
import { Product } from 'src/data.type';
import { ProductService } from '../services/product.service';

@Component({
  selector: 'app-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.css']
})
export class SearchComponent implements OnInit, OnDestroy {
  paramsQue = '';
  productData: Product[] = [];
  noDataFoundMessage = '';
  errorMessage = '';
  isLoading = false;
  loadingText = 'Loading search results...';

  private readonly destroy$ = new Subject<void>();

  constructor(
    private activeRoute: ActivatedRoute,
    private productService: ProductService,
    private titleService: Title
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('E-Comm | Search');

    this.activeRoute.queryParamMap
      .pipe(takeUntil(this.destroy$))
      .subscribe(params => {
        this.paramsQue = this.decodeSearchTerm(params.get('q') || '');
        this.loadSearchResults();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private decodeSearchTerm(value: string): string {
    return value
      .replace(/&#x20;|&#32;|&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  private loadSearchResults(): void {
    this.productData = [];
    this.errorMessage = '';

    if (!this.paramsQue) {
      this.noDataFoundMessage = 'Please enter a product name or category';
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.noDataFoundMessage = '';

    this.productService.searchProducts(this.paramsQue)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (products: Product[]) => {
          this.productData = products;
          this.noDataFoundMessage = products.length ? '' : 'No products found';
          this.isLoading = false;
        },
        error: () => {
          this.errorMessage = 'Products could not be loaded right now. Please try again.';
          this.isLoading = false;
        }
      });
  }
}
