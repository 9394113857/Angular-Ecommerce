import { Component, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { AdminIntentReviewService, ReviewIntentRecord, ReviewQueueStatus } from '../services/admin-intent-review.service';
@Component({selector:'app-admin-home',templateUrl:'./admin-home.component.html',styleUrls:['./admin-home.component.css']})
export class AdminHomeComponent implements OnInit {
  readonly pageSize=20;
  intents:string[]=[]; records:ReviewIntentRecord[]=[];
  selectedIntents:{[recordId:number]:string}={};
  status:ReviewQueueStatus='pending'; total=0; offset=0;
  loadingIntents=false; loadingQueue=false; submittingId:number|null=null;
  errorMessage=''; successMessage='';
  constructor(private titleService:Title,private reviewService:AdminIntentReviewService) {}
  ngOnInit():void { this.titleService.setTitle('E-Comm | Admin Intent Review'); this.loadDashboard(); }
  get currentPage():number { return this.total===0?0:Math.floor(this.offset/this.pageSize)+1; }
  get totalPages():number { return Math.ceil(this.total/this.pageSize); }
  loadDashboard():void {
    this.loadingIntents=true; this.errorMessage='';
    this.reviewService.getSupportedIntents().subscribe({
      next:r=>{this.intents=r.intents||[];this.loadingIntents=false;this.loadQueue();},
      error:e=>{this.loadingIntents=false;this.errorMessage=this.errorText(e,'Could not load the trusted intent catalogue. Please try again.');}
    });
  }
  loadQueue():void {
    this.loadingQueue=true;this.errorMessage='';this.successMessage='';
    this.reviewService.getReviewQueue(this.status,this.pageSize,this.offset).subscribe({
      next:r=>{
        this.records=r.items||[];this.total=r.total||0;
        this.records.forEach(item=>{
          if(this.selectedIntents[item.id]===undefined) this.selectedIntents[item.id]=item.actual_intent||(this.intents.includes(item.predicted_intent)?item.predicted_intent:'');
        });
        this.loadingQueue=false;
      },
      error:e=>{this.loadingQueue=false;this.errorMessage=this.errorText(e,'Could not load the review queue. Please try again.');}
    });
  }
  changeStatus(status:ReviewQueueStatus):void {if(this.status===status)return;this.status=status;this.offset=0;this.loadQueue();}
  previousPage():void {if(this.offset===0||this.loadingQueue)return;this.offset=Math.max(0,this.offset-this.pageSize);this.loadQueue();}
  nextPage():void {if(this.offset+this.pageSize>=this.total||this.loadingQueue)return;this.offset+=this.pageSize;this.loadQueue();}
  submitReview(record:ReviewIntentRecord):void {
    const intent=this.selectedIntents[record.id];
    if(!intent||!this.intents.includes(intent)||this.submittingId!==null)return;
    this.submittingId=record.id;this.errorMessage='';this.successMessage='';
    this.reviewService.submitReview(record.id,intent).subscribe({
      next:()=>{this.submittingId=null;this.successMessage=`Review saved for record #${record.id}.`;this.loadQueue();},
      error:e=>{this.submittingId=null;this.errorMessage=this.errorText(e,'The review could not be saved. Please refresh and try again.');}
    });
  }
  trackByRecordId(_index:number,record:ReviewIntentRecord):number{return record.id;}
  private errorText(error:any,fallback:string):string {
    if(error?.status===401)return 'Your admin session could not be verified. Please sign in again.';
    if(error?.status===403)return 'This account is not authorized to review assistant intents.';
    return error?.error?.error||error?.error?.message||fallback;
  }
}
