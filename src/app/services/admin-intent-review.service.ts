import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
export type ReviewQueueStatus = 'pending' | 'reviewed' | 'all';
export interface ReviewIntentRecord { id:number; user_message:string; predicted_intent:string; confidence_score:number|null; actual_intent:string|null; model_version:string|null; created_at:string|null; reviewer_user_id:number|null; reviewed_at:string|null; }
export interface ReviewQueueResponse { items:ReviewIntentRecord[]; total:number; limit:number; offset:number; status:ReviewQueueStatus; }
export interface ReviewIntentCatalogue { intents:string[]; total:number; }
@Injectable({providedIn:'root'})
export class AdminIntentReviewService {
  private readonly baseUrl='https://assistant-service-g24j.onrender.com/api/v1/assistant';
  constructor(private http:HttpClient) {}
  getSupportedIntents():Observable<ReviewIntentCatalogue> { return this.http.get<ReviewIntentCatalogue>(`${this.baseUrl}/training/review-intents`); }
  getReviewQueue(status:ReviewQueueStatus,limit:number,offset:number):Observable<ReviewQueueResponse> {
    const params=new HttpParams().set('status',status).set('limit',limit).set('offset',offset);
    return this.http.get<ReviewQueueResponse>(`${this.baseUrl}/training/review-queue`,{params});
  }
  submitReview(recordId:number,actualIntent:string):Observable<unknown> { return this.http.post(`${this.baseUrl}/training/${recordId}/review`,{actual_intent:actualIntent}); }
}
