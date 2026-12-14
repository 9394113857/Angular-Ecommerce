import {TestBed} from '@angular/core/testing';
import {HttpClientTestingModule,HttpTestingController} from '@angular/common/http/testing';
import {AdminIntentReviewService} from './admin-intent-review.service';
describe('AdminIntentReviewService',()=>{
 let service:AdminIntentReviewService;let http:HttpTestingController;
 const base='https://assistant-service-g24j.onrender.com/api/v1/assistant';
 beforeEach(()=>{TestBed.configureTestingModule({imports:[HttpClientTestingModule]});service=TestBed.inject(AdminIntentReviewService);http=TestBed.inject(HttpTestingController);});
 afterEach(()=>http.verify());
 it('loads trusted intents',()=>{service.getSupportedIntents().subscribe(r=>expect(r.intents).toEqual(['greeting','show_orders']));const req=http.expectOne(`${base}/training/review-intents`);expect(req.request.method).toBe('GET');req.flush({intents:['greeting','show_orders'],total:2});});
 it('requests a filtered page',()=>{service.getReviewQueue('pending',20,40).subscribe();const req=http.expectOne(r=>r.url===`${base}/training/review-queue`&&r.params.get('status')==='pending'&&r.params.get('limit')==='20'&&r.params.get('offset')==='40');expect(req.request.method).toBe('GET');req.flush({items:[],total:0,limit:20,offset:40,status:'pending'});});
 it('posts the selected actual intent',()=>{service.submitReview(17,'show_orders').subscribe();const req=http.expectOne(`${base}/training/17/review`);expect(req.request.method).toBe('POST');expect(req.request.body).toEqual({actual_intent:'show_orders'});req.flush({message:'ok'});});
});
