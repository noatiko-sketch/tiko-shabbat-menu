import {categoryLabel,duplicateCategory} from './custom-categories.ts';
import {family} from './family.ts';

export const shoppingCategories = {
 produce:'ירקות ופירות', cleaning:'מוצרי ניקוי', legumes:'קטניות', cereal:'דגני בוקר',
 dairy:'מוצרי חלב', fresh:'דגים, בשר ועוף טריים', water:'מים', frozen:'קפואים', canned:'שימורים', general:'כללי',
} as const;
export type ShoppingCategory = string;
export const SHOPPING_NAME_MAX_LENGTH=100;
export const SHOPPING_NOTE_MAX_LENGTH=300;
export const SHOPPING_QUANTITY_MAX_LENGTH=60;
export const allShoppingCategories=(state?:Pick<ShoppingState,'categories'>):Record<string,string>=>({...shoppingCategories,...state?.categories});
export type ShoppingProduct = {id:string;name:string;category:ShoppingCategory;catalogRemoved?:true};
export type ShoppingItem = {productId:string;quantity:string;note?:string;bought:boolean;added_by?:string;updated_by:string;updated_at:string};
export type ShoppingState = {revision:number;categories?:Record<string,string>;defaultProductIds?:string[];hiddenDefaults?:string[];products:ShoppingProduct[];items:ShoppingItem[];receipts:{id:string;actor:string}[]};
export type ShoppingImportItem = {name:string;category:ShoppingCategory;quantity:string};
export type ShoppingAction = {type:'shopping_category_add'|'shopping_add'|'shopping_note'|'shopping_rename'|'shopping_quantity'|'shopping_toggle'|'shopping_remove'|'shopping_catalog_remove'|'shopping_clear_bought'|'shopping_recategorize'|'shopping_import'|'shopping_default_save'|'shopping_default_remove';mutationId:string;revision?:number;id?:string;label?:string;productId?:string;rememberCategory?:boolean;skipExisting?:boolean;name?:string;category?:string;quantity?:string;note?:string;bought?:boolean;items?:ShoppingImportItem[]};
export type ShoppingSnapshot = {status:'ready';storage:'google-drive';state_id:string;shopping:ShoppingState};
export class ShoppingError extends Error {status:number;constructor(message:string,status=400){super(message);this.status=status;}}
const shoppingCheck=(ok:unknown,message:string,status=400)=>{if(!ok)throw new ShoppingError(message,status);};
export const shoppingName=(name:string)=>name.normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('he');
export function readShopping(state:Record<string,any>):ShoppingState {
 return state.shopping ? structuredClone(state.shopping) : {revision:0,products:[],items:[],receipts:[]};
}
export function shoppingSnapshot(state:Record<string,any>):ShoppingSnapshot {
 // Mutation receipts stay on the server; clients only need the current revision.
 return {status:'ready',storage:'google-drive',state_id:'1wc9VbyXuLl9QTWVPLUYiU1vUQjz1vmZI',shopping:{...readShopping(state),receipts:[]}};
}
// Keep product details as long as an item or a permanent list entry references them.
function pruneRemovedProducts(state:ShoppingState) {
 const referenced=new Set(state.defaultProductIds);
 for(const item of state.items)referenced.add(item.productId);
 state.products=state.products.filter(product=>!product.catalogRemoved||referenced.has(product.id));
}
export function editShopping(source:ShoppingState,action:ShoppingAction,actor:string,now:string):ShoppingState {
 shoppingCheck(family.includes(actor as any),'יש לבחור פרופיל.',401);
 shoppingCheck(typeof action.mutationId==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(action.mutationId),'מזהה פעולה לא תקין.');
 if(action.type==='shopping_import'){
  shoppingCheck(Array.isArray(action.items)&&action.items.length>0&&action.items.length<=80,'יש לבחור בין מוצר אחד ל־80 מוצרים.');
  shoppingCheck(action.mutationId.length<=70,'מזהה ייבוא לא תקין.');
  let next=structuredClone(source);
  for(const [index,item] of action.items!.entries()){
   shoppingCheck(item&&typeof item==='object','מוצר לא תקין.');
   next=editShopping(next,{type:'shopping_add',name:item.name,category:item.category,quantity:item.quantity,skipExisting:action.skipExisting,mutationId:action.mutationId+'-'+index},actor,now);
  }
  if(next.revision!==source.revision)next.revision=source.revision+1;return next;
 }
 const s=structuredClone(source);
 if(action.type==='shopping_category_add'){
  const id=String(action.id||''),label=categoryLabel(String(action.label||''));
  shoppingCheck(/^custom-[a-z0-9-]{1,43}$/.test(id)&&label.length>0&&label.length<=70,'קטגוריה לא תקינה.');
  const categories=allShoppingCategories(s);
  shoppingCheck(!Object.prototype.hasOwnProperty.call(categories,id),'הקטגוריה כבר קיימת.');
  shoppingCheck(!duplicateCategory(categories,label),'הקטגוריה כבר קיימת.');
  s.categories={...s.categories,[id]:label};
 }else if(action.type==='shopping_default_save'||action.type==='shopping_default_remove'){
  shoppingCheck(typeof action.name==='string','יש לכתוב שם מוצר.');
  const name=action.name!.normalize('NFKC').replace(/\s+/g,' ').trim();
  shoppingCheck(name.length>0&&name.length<=100,'יש לכתוב שם מוצר עד 100 תווים.');
  const key=shoppingName(name);
  // Explicit membership starts empty, replacing the old inferred/seeded defaults.
  s.defaultProductIds||=[];
  if(action.type==='shopping_default_remove'){
   const ids=new Set(s.products.filter(p=>shoppingName(p.name)===key).map(p=>p.id));
   s.defaultProductIds=s.defaultProductIds.filter(id=>!ids.has(id));
   pruneRemovedProducts(s);
  }else {
   shoppingCheck(Object.prototype.hasOwnProperty.call(allShoppingCategories(s),action.category||''),'יש לבחור קטגוריה.');
   let product=s.products.find(p=>shoppingName(p.name)===key);
   if(product)product.category=action.category as ShoppingCategory;
   else {shoppingCheck(s.products.length<2000,'המאגר מכיל כבר 2,000 מוצרים.');product={id:'p-'+action.mutationId,name,category:action.category as ShoppingCategory};s.products.push(product);}
   if(!s.defaultProductIds.includes(product.id))s.defaultProductIds.push(product.id);
  }
 }else if(action.type==='shopping_add'){
  let product=s.products.find(p=>p.id===action.productId);
  if(action.productId)shoppingCheck(product&&!product.catalogRemoved,'המוצר אינו במאגר. יש לרענן את הרשימה.');
  const existing=product||s.products.find(p=>typeof action.name==='string'&&shoppingName(p.name)===shoppingName(action.name));
  if(action.skipExisting&&existing&&s.items.some(item=>item.productId===existing.id))return s;
  if(!action.productId){
   shoppingCheck(typeof action.name==='string','יש לכתוב שם מוצר.');
   const name=action.name!.replace(/\s+/g,' ').trim();
   shoppingCheck(name.length>0&&name.length<=100,'יש לכתוב שם מוצר עד 100 תווים.');
   shoppingCheck(Object.prototype.hasOwnProperty.call(allShoppingCategories(s),action.category||''),'יש לבחור קטגוריה.');
   product=s.products.find(p=>shoppingName(p.name)===shoppingName(name));
   if(!product){
    shoppingCheck(s.products.length<2000,'המאגר מכיל כבר 2,000 מוצרים.');
    product={id:'p-'+action.mutationId,name,category:action.category as ShoppingCategory};s.products.push(product);
   }else if(action.rememberCategory===true)product.category=action.category as ShoppingCategory;
   // Manual additions and photo imports learn the product again. Adding a saved
   // permanent-list entry uses skipExisting and leaves its catalog status intact.
   if(!action.skipExisting)delete product.catalogRemoved;
  }
  shoppingCheck(product,'המוצר אינו במאגר. יש לרענן את הרשימה.');
  shoppingCheck(action.quantity===undefined||typeof action.quantity==='string'&&action.quantity.length<=SHOPPING_QUANTITY_MAX_LENGTH,'כמות ארוכה מדי — עד 60 תווים.');
  shoppingCheck(action.note===undefined||typeof action.note==='string'&&action.note.length<=SHOPPING_NOTE_MAX_LENGTH,'יש לכתוב הערה עד 300 תווים.');
  const item=s.items.find(i=>i.productId===product!.id);
  const quantity=action.quantity?.trim()??item?.quantity??'';
  if(item){
   // A bought item added again is a new request; pending duplicates keep their requester.
   if(item.bought)item.added_by=actor;
   if(!item.note&&action.note?.trim())item.note=action.note.trim();
   Object.assign(item,{quantity,bought:false,updated_by:actor,updated_at:now});
  }
  else {shoppingCheck(s.items.length<500,'אפשר להוסיף עד 500 מוצרים לרשימה.');s.items.push({productId:product!.id,quantity,...(action.note?.trim()?{note:action.note.trim()}:{}),bought:false,added_by:actor,updated_by:actor,updated_at:now});}
 }else if(action.type==='shopping_rename'){
  const product=s.products.find(p=>p.id===action.productId);
  shoppingCheck(product&&s.items.some(item=>item.productId===product.id),'המוצר כבר הוסר מהרשימה.');
  const name=typeof action.name==='string'?action.name.replace(/\s+/g,' ').trim():'';
  shoppingCheck(name.length>0&&name.length<=SHOPPING_NAME_MAX_LENGTH,'יש לכתוב שם מוצר עד 100 תווים.');
  const key=shoppingName(name);
  shoppingCheck(!s.products.some(p=>p.id!==product!.id&&shoppingName(p.name)===key),'כבר קיים מוצר בשם הזה.');
  product!.name=name;
 }else if(action.type==='shopping_note'){
  const item=s.items.find(i=>i.productId===action.productId);shoppingCheck(item,'המוצר כבר הוסר מהרשימה.');
  shoppingCheck(typeof action.note==='string'&&action.note.length<=SHOPPING_NOTE_MAX_LENGTH,'יש לכתוב הערה עד 300 תווים.');
  const note=action.note!.trim();
  // Keep the purchase timestamp used by the weekly cleanup.
  if(note)item!.note=note;else delete item!.note;
 }else if(action.type==='shopping_quantity'){
  const item=s.items.find(i=>i.productId===action.productId);
  shoppingCheck(item,'המוצר כבר הוסר מהרשימה.');
  shoppingCheck(typeof action.quantity==='string'&&action.quantity.length<=SHOPPING_QUANTITY_MAX_LENGTH,'יש להזין כמות עד 60 תווים.');
  // Keep the purchase timestamp used by the weekly cleanup.
  item!.quantity=action.quantity!.trim();
 }else if(action.type==='shopping_toggle'||action.type==='shopping_remove'){
  const item=s.items.find(i=>i.productId===action.productId);shoppingCheck(item,'המוצר כבר הוסר מהרשימה. יש לרענן.');
  if(action.type==='shopping_toggle'){
   shoppingCheck(typeof action.bought==='boolean','סימון קנייה לא תקין.');
   Object.assign(item!,{bought:action.bought,updated_by:actor,updated_at:now});
  }else{
   s.items=s.items.filter(i=>i.productId!==action.productId);
   pruneRemovedProducts(s);
  }
 }else if(action.type==='shopping_clear_bought'){
  s.items=s.items.filter(i=>!i.bought);
  pruneRemovedProducts(s);
 }else if(action.type==='shopping_catalog_remove'){
  const product=s.products.find(p=>p.id===action.productId);
  shoppingCheck(product&&!product.catalogRemoved,'המוצר כבר הוסר מהמאגר.',409);
  product!.catalogRemoved=true;
  pruneRemovedProducts(s);
 }else if(action.type==='shopping_recategorize'){
  const product=s.products.find(p=>p.id===action.productId);shoppingCheck(product,'המוצר אינו במאגר.');
  shoppingCheck(Object.prototype.hasOwnProperty.call(allShoppingCategories(s),action.category||''),'יש לבחור קטגוריה.');
  product!.category=action.category as ShoppingCategory;
 }
 else throw new ShoppingError('פעולת קניות לא מוכרת.');
 s.revision++;return s;
}
export function shoppingAction(original:Record<string,any>,action:ShoppingAction,actor:string,now:string){
 shoppingCheck(family.includes(actor as any),'יש לבחור פרופיל.',401);
 const current=readShopping(original),receipt=current.receipts.find(r=>r.id===action.mutationId);
 if(receipt){shoppingCheck(receipt.actor===actor,'מזהה פעולה לא תקין.',409);return {state:original,changed:false,response:{snapshot:shoppingSnapshot(original)}};}
 shoppingCheck(action.revision===current.revision,'רשימת הקניות השתנתה אצל בן משפחה אחר. יש לנסות שוב לאחר הרענון.',409);
 const next=editShopping(current,action,actor,now);
 next.receipts=[...next.receipts,{id:action.mutationId,actor}].slice(-80);
 const state={...original,shopping:next};
 return {state,changed:true,response:{snapshot:shoppingSnapshot(state)}};
}

// A bounded daily allowance in the existing locked Drive file, not an isolate-local counter.
// A failed provider call still consumes its reservation; replays cannot bypass the limit.
export function reserveShoppingScan(original:Record<string,any>,mutationId:string,actor:string,now:string){
 shoppingCheck(family.includes(actor as any),'יש לבחור פרופיל.',401);
 shoppingCheck(typeof mutationId==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(mutationId),'מזהה צילום לא תקין.');
 const day=now.slice(0,10),previous=original.shopping_scan_usage;
 const requests:{id:string;actor:string}[]=previous?.day===day?previous.requests:[];
 shoppingCheck(Array.isArray(requests),'מונה הצילומים דורש בדיקה.',503);
 shoppingCheck(!requests.some(r=>r.id===mutationId),'הצילום כבר נשלח לפענוח. יש להתחיל צילום חדש.',409);
 shoppingCheck(requests.length<30,'הגעתם למכסת 30 הצילומים המשפחתית להיום. אפשר להוסיף מוצרים ידנית.',429);
 const state={...original,shopping_scan_usage:{day,requests:[...requests,{id:mutationId,actor}]}};
 return {state,changed:true,response:{snapshot:shoppingSnapshot(state),scan_reserved:true}};
}

// Compare Jerusalem wall-clock dates so Saturday noon follows DST automatically.
function shoppingLocalTime(now:string){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now));
 const get=(type:string)=>parts.find(p=>p.type===type)!.value;
 return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
}
export function clearWeeklyBought(state:Record<string,any>,now:string){
 if(!state.shopping)return false;
 const local=shoppingLocalTime(now),date=new Date(local.slice(0,10)+'T12:00:00Z');
 let days=(date.getUTCDay()+1)%7;
 if(days===0&&local.slice(11)<'12:00:00')days=7;
 date.setUTCDate(date.getUTCDate()-days);
 const cutoff=date.toISOString().slice(0,10)+'T12:00:00';
 if(state.shopping_bought_cleared_through>=cutoff)return false;
 const shopping=readShopping(state);
 shopping.items=shopping.items.filter(item=>{
  if(!item.bought)return true;
  // A delayed invocation must retain purchases made after this week's cutoff.
  if(!item.updated_at||!Number.isFinite(Date.parse(item.updated_at)))return true;
  return shoppingLocalTime(item.updated_at)>=cutoff;
 });
 if(shopping.items.length===state.shopping.items.length)return false;
 pruneRemovedProducts(shopping);
 shopping.revision++;state.shopping=shopping;
 state.shopping_bought_cleared_through=cutoff;
 return true;
}
