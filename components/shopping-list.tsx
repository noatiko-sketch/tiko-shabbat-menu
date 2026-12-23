'use client';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {ShoppingCategorySelect} from '@/components/category-creator';
import {apiFetch} from '@/lib/google-transport';
import {useAppBack} from '@/components/app-back';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ListPlus,Check,ChevronDown,CircleHelp,LoaderCircle,MessageSquare,Pencil,Plus,Search,ShoppingCart,Trash2,X} from 'lucide-react';
import {allShoppingCategories,SHOPPING_NAME_MAX_LENGTH,SHOPPING_NOTE_MAX_LENGTH,SHOPPING_QUANTITY_MAX_LENGTH,shoppingName,type ShoppingAction,type ShoppingCategory,type ShoppingProduct,type ShoppingSnapshot} from '@/lib/shopping';
import {confirmShoppingAddition} from '@/lib/shopping-addition';
import {ALL_SHOPPING_PRODUCTS,shoppingCategoryProducts} from '@/lib/shopping-category-products';
import {ShoppingPhotoImport} from '@/components/shopping-photo-import';
import {ShoppingDefaults} from '@/components/shopping-defaults';
import {ShoppingMutations,acceptShoppingMutation} from '@/lib/shopping-mutations';

type ItemEditor={productId:string;field:'note'|'quantity'|'name';original:string;value:string};

export function ShoppingList({person,onSavingChange}:{person:string;onSavingChange:(saving:boolean)=>void}){
 const [snapshot,setSnapshot]=useState<ShoppingSnapshot|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const [name,setName]=useState(''),[category,setCategory]=useState<ShoppingCategory>(ALL_SHOPPING_PRODUCTS),[quantity,setQuantity]=useState(''),[adding,setAdding]=useState(false),[showAdd,setShowAdd]=useState(false);
 const [search,setSearch]=useState(''),[filter,setFilter]=useState(''),[clearConfirm,setClearConfirm]=useState(false),[moving,setMoving]=useState<string|null>(null);
 const [catalogRemoval,setCatalogRemoval]=useState<ShoppingProduct|null>(null);
 const [selectedProductId,setSelectedProductId]=useState<string|null>(null);
 const [note,setNote]=useState('');
 const [itemEditor,setItemEditor]=useState<ItemEditor|null>(null),[savingItem,setSavingItem]=useState(false);
 const snapshotRef=useRef(snapshot),pending=useRef(false),version=useRef(0),mounted=useRef(true),flight=useRef<AbortController|null>(null);
 snapshotRef.current=snapshot;
 const queue=useRef<ShoppingMutations|null>(null);
 if(!queue.current)queue.current=new ShoppingMutations(()=>snapshotRef.current,s=>{snapshotRef.current=s;if(mounted.current)setSnapshot(s);},active=>{pending.current=active;if(mounted.current){setSaving(active);onSavingChange(active);}},person);
 const refresh=useCallback(async(background=false)=>{
  if(!person||pending.current)return;
  flight.current?.abort();const controller=new AbortController();flight.current=controller;const started=version.current;
  const timeout=setTimeout(()=>controller.abort(),35000);if(!background)setLoading(true);
  try{
   const r=await apiFetch('/api/shopping',{cache:'no-store',headers:{'x-family-member':encodeURIComponent(person)},signal:controller.signal});
   const result=await r.json() as ShoppingSnapshot & {detail?:string};if(!mounted.current||started!==version.current||flight.current!==controller)return;
   if(!r.ok||result.status!=='ready'||!result.shopping)throw Error(result.detail||'רשימת הקניות לא נטענה.');
   snapshotRef.current=result;setSnapshot(result);
  }catch(e){if(mounted.current&&started===version.current&&flight.current===controller)setError(controller.signal.aborted?'הטעינה ארכה יותר מדי. אפשר לנסות שוב.':(e as Error).message);}
  finally{clearTimeout(timeout);if(mounted.current&&flight.current===controller)setLoading(false);}
 },[person]);
 useEffect(()=>{mounted.current=true;void refresh();return()=>{mounted.current=false;flight.current?.abort();onSavingChange(false);};},[refresh,onSavingChange]);
 useEffect(()=>{
  const update=()=>{if(document.visibilityState==='visible'&&!pending.current)void refresh(true);};
  const timer=setInterval(update,30000);document.addEventListener('visibilitychange',update);window.addEventListener('online',update);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('online',update);};
 },[refresh]);
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(pending.current)event.preventDefault();};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
 const act=async(fields:Omit<ShoppingAction,'mutationId'|'revision'>,background=false)=>{
  const confirmed=snapshotRef.current&&confirmShoppingAddition(snapshotRef.current.shopping,fields,message=>window.confirm(message));
  if(!confirmed)return fields.skipExisting===true;
  return actApproved(confirmed,background);
 };
 const actApproved=async(fields:Omit<ShoppingAction,'mutationId'|'revision'>,background=false)=>{
  setError('');version.current++;flight.current?.abort();
  const reportError=(e:unknown)=>{if(mounted.current){setError(`השינוי לא אושר ונשארה הרשימה האחרונה שנשמרה. ${(e as Error).message||'יש לבדוק את החיבור ולנסות שוב.'}`);void refresh(true);}};
  try{
   const action={...fields,mutationId:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')};
   const completion=queue.current!.enqueue(action,async revision=>{
    const r=await apiFetch('/api/shopping',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(35000),headers:{'content-type':'application/json','x-family-member':encodeURIComponent(person)},body:JSON.stringify({...action,revision})});
    const result=await r.json() as {snapshot?:ShoppingSnapshot;detail?:string};if(!r.ok||!result.snapshot?.shopping)throw Error(result.detail||'לא התקבל אישור שמירה.');return result.snapshot;
   });
   return acceptShoppingMutation(completion,background,reportError);
  }catch(e){
   reportError(e);return false;
  }
 };
 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(adding)return;setAdding(true);const submitted=name,submittedQuantity=quantity,submittedNote=note;
  const allProducts=category===ALL_SHOPPING_PRODUCTS;
  const products=snapshotRef.current?.shopping.products.filter(product=>!product.catalogRemoved)||[];
  const product=products.find(p=>p.id===selectedProductId)
   ||products.find(p=>(allProducts||p.category===category)&&shoppingName(p.name)===shoppingName(name));
  const ok=await act(product
   ?{type:'shopping_add',productId:product.id,quantity,note}
   :{type:'shopping_add',name,category:allProducts?'general':category,quantity,note,rememberCategory:!allProducts});
  if(mounted.current){if(ok){setName(value=>value===submitted?'':value);setQuantity(value=>value===submittedQuantity?'':value);setNote(value=>value===submittedNote?'':value);setSelectedProductId(value=>value===selectedProductId?null:value);}setAdding(false);}
 };
 const saveItem=async(value:string)=>{
  if(!itemEditor||savingItem)return;
  const {productId,field,original}=itemEditor;
  const shopping=snapshotRef.current?.shopping;
  const current=shopping?.items.find(item=>item.productId===productId);
  const currentValue=field==='name'?shopping?.products.find(product=>product.id===productId)?.name:current?.[field];
  if(!current||(currentValue||'')!==original){
   setError('המוצר או הערך השתנו. יש לפתוח מחדש את העריכה.');
   return;
  }
  setSavingItem(true);
  const ok=await act(field==='name'
   ?{type:'shopping_rename',productId,name:value}
   :field==='note'
    ?{type:'shopping_note',productId,note:value}
    :{type:'shopping_quantity',productId,quantity:value});
  if(mounted.current){
   if(ok)setItemEditor(null);
   setSavingItem(false);
  }
 };
 useAppBack(showAdd,1,()=>setShowAdd(false),adding);
 useAppBack(!!moving||clearConfirm,2,()=>{if(clearConfirm)setClearConfirm(false);else setMoving(null);});
 useAppBack(!!catalogRemoval,4,()=>setCatalogRemoval(null));
 const editingItemId=itemEditor?.productId;
 useEffect(()=>{
  if(editingItemId&&!snapshot?.shopping.items.some(item=>item.productId===editingItemId))setItemEditor(null);
 },[editingItemId,snapshot]);
 useAppBack(!!itemEditor,3,()=>setItemEditor(null),savingItem);
 const shoppingCategories=allShoppingCategories(snapshot?.shopping);
 const createCategory=(id:string,label:string)=>act({type:'shopping_category_add',id,label});
 const data=snapshot?.shopping,products=data?.products||[],items=data?.items||[];
 const categoryProducts=showAdd?shoppingCategoryProducts(products,category,name):[];
 const remaining=items.filter(i=>!i.bought),bought=items.filter(i=>i.bought),byId=new Map(products.map(p=>[p.id,p]));
 const catalogProducts=products.filter(product=>!product.catalogRemoved);
 const catalog=catalogProducts.filter(product=>(!filter||product.category===filter)&&product.name.includes(search.trim())).sort((a,b)=>a.name.localeCompare(b.name,'he'));
 const categorySelect=(product:ShoppingProduct,onChange:(category:ShoppingCategory)=>void,disabled=false)=><label>קטגוריה של {product.name}
  <ShoppingCategorySelect label={`קטגוריה של ${product.name}`} value={product.category} categories={shoppingCategories} onCreate={createCategory} onChange={onChange} disabled={disabled}/>
 </label>;
 const moveCategory=(product:ShoppingProduct,category:ShoppingCategory)=>act({type:'shopping_recategorize',productId:product.id,category});
 const categoryEditor=(product:ShoppingProduct)=>moving===product.id&&<div className="shopping-category-editor">
  {categorySelect(product,category=>{setMoving(null);void moveCategory(product,category);})}
  <button type="button" onClick={()=>setMoving(null)}>סגירה</button>
 </div>;
 const moveButton=(product:ShoppingProduct)=><button className="shopping-remove" type="button" title="שינוי קטגוריה" aria-label={`שינוי קטגוריה של ${product.name}`} aria-expanded={moving===product.id} disabled={savingItem} onClick={()=>{
  setItemEditor(null);
  setMoving(moving===product.id?null:product.id);
 }}><Pencil size={16}/></button>;
 const defaultButton=(product:ShoppingProduct)=>{const selected=data?.defaultProductIds?.includes(product.id)||false;return <button className={`shopping-remove shopping-default-pin ${selected?'is-pinned':''}`} type="button" aria-pressed={selected} aria-label={`${selected?'הסרת':'הוספת'} ${product.name} ${selected?'מהרשימה':'לרשימה'} הקבועה`} title={selected?'הסרה מהרשימה הקבועה':'הוספה לרשימה הקבועה'} onClick={()=>void act({type:selected?'shopping_default_remove':'shopping_default_save',name:product.name,category:product.category},true)}><ListPlus size={19}/></button>;};
 const toggleItemEditor=(productId:string,field:ItemEditor['field'],original:string)=>{
  setMoving(null);
  setItemEditor(itemEditor?.productId===productId&&itemEditor.field===field?null:{productId,field,original,value:original});
 };
 const renderItem=(product:ShoppingProduct,item:typeof items[number])=><li className={`shopping-row ${item.bought?'is-bought':''}`} key={product.id}>
  <label className="shopping-check"><input type="checkbox" checked={item.bought} onChange={e=>void act({type:'shopping_toggle',productId:product.id,bought:e.target.checked})}/><span className="shopping-checkmark" aria-hidden="true">{item.bought&&<Check size={20}/>}</span><span className="shopping-item-copy"><strong>{product.name}</strong>{item.note&&<small className="shopping-item-note" dir="auto">{item.note}</small>}{item.quantity&&<small>{item.quantity}</small>}<small className="shopping-added-by">{item.added_by?`נוסף על ידי ${item.added_by}`:item.updated_by?`עדכון אחרון: ${item.updated_by}`:"מי שהוסיף לא תועד"}</small></span><span className="sr-only">{item.bought?' — נקנה, ביטול הסימון יחזיר לרשימה':' — סימון כנקנה'}</span></label>
  <button
   className={`shopping-remove shopping-note-button ${item.note?'has-note':''}`}
   type="button"
   title={item.note?'עריכת הערה':'הוספת הערה'}
   aria-label={`${item.note?'עריכת':'הוספת'} הערה ל${product.name}`}
   aria-expanded={itemEditor?.productId===product.id&&itemEditor.field==='note'}
   disabled={savingItem}
   onClick={()=>toggleItemEditor(product.id,'note',item.note||'')}
  ><MessageSquare size={18}/></button>
  <button
   className="shopping-remove" type="button" title="עריכת שם, כמות וקטגוריה"
   aria-label={`עריכת שם, כמות וקטגוריה של ${product.name}`}
   aria-expanded={itemEditor?.productId===product.id&&itemEditor.field!=='note'}
   disabled={savingItem}
   onClick={()=>{if(itemEditor?.productId===product.id&&itemEditor.field==='name')setItemEditor(null);else toggleItemEditor(product.id,'quantity',item.quantity||'');}}
  ><Pencil size={16}/></button>
  <button className="shopping-remove" type="button" title="הסרה מרשימת הקניות" aria-label={`הסרת ${product.name} מהרשימה`} onClick={()=>void act({type:'shopping_remove',productId:product.id})}><X size={17}/></button>
  {defaultButton(product)}
  {itemEditor?.productId===product.id&&<div className="shopping-item-editor">
   {itemEditor.field==='quantity'&&<div className="shopping-item-editor-actions">
    <button type="button" disabled={savingItem||itemEditor.value.trim()!==itemEditor.original} onClick={()=>toggleItemEditor(product.id,'name',product.name)}>שינוי שם המוצר</button>
   </div>}
   <form className="shopping-form" key={itemEditor.field} onSubmit={event=>{event.preventDefault();void saveItem(itemEditor.value);}}>
    {itemEditor.field==='note'?<label>הערה ל{product.name}
     <textarea autoFocus dir="auto" rows={2} value={itemEditor.value} maxLength={SHOPPING_NOTE_MAX_LENGTH} disabled={savingItem}
      onChange={event=>setItemEditor({...itemEditor,value:event.target.value})}/>
    </label>:<label>{itemEditor.field==='name'?'שם המוצר':`כמות של ${product.name}`}
     <input autoFocus dir="auto" value={itemEditor.value} required={itemEditor.field==='name'}
      maxLength={itemEditor.field==='name'?SHOPPING_NAME_MAX_LENGTH:SHOPPING_QUANTITY_MAX_LENGTH} disabled={savingItem}
      onChange={event=>setItemEditor({...itemEditor,value:event.target.value})}/>
    </label>}
    {itemEditor.field==='name'&&<small>השם יתעדכן גם במאגר המוצרים וברשימה הקבועה אם המוצר נמצא בה.</small>}
    <div className="shopping-item-editor-actions">
     <button type="submit" disabled={savingItem||itemEditor.value.trim()===itemEditor.original||itemEditor.field==='name'&&!itemEditor.value.trim()}>שמירה</button>
     {itemEditor.field==='note'&&item.note&&<button type="button" disabled={savingItem} onClick={()=>void saveItem('')}>מחיקת הערה</button>}
     <button type="button" disabled={savingItem} onClick={()=>setItemEditor(null)}>ביטול</button>
    </div>
   </form>
   {itemEditor.field==='quantity'&&<div className="shopping-category-editor">
    {categorySelect(product,async category=>{
     if(savingItem)return;
     setSavingItem(true);
     const ok=await moveCategory(product,category);
     if(mounted.current){
      if(ok&&itemEditor.value.trim()===itemEditor.original)setItemEditor(null);
      setSavingItem(false);
     }
    },savingItem)}
   </div>}
  </div>}
 </li>;
 return <section className="shopping" aria-label="רשימת קניות">
  <header className="shopping-compact-header"><h1>רשימת קניות{snapshot&&<span className="shopping-count" aria-label={`${remaining.length} מוצרים לקנייה`}>{remaining.length}</span>}</h1>{person&&snapshot&&<button type="button" className="shopping-add-trigger" aria-expanded={showAdd} aria-controls="shopping-add-panel" onClick={()=>{if(!showAdd){setCategory(ALL_SHOPPING_PRODUCTS);setSelectedProductId(null);}setShowAdd(!showAdd);}}>{showAdd?<X size={19}/>:<Plus size={19}/>} {showAdd?'סגירה':'הוספה'}</button>}</header>
  {!person?<p className="shopping-empty">יש לבחור בן משפחה למעלה כדי לפתוח את רשימת הקניות.</p>:<>
   {error&&<div className="shopping-error" role="alert"><p>{error}</p><button type="button" disabled={saving} onClick={()=>{setError('');void refresh();}}>טעינה מחדש</button></div>}
   {loading&&!snapshot?<p className="shopping-loading" role="status"><LoaderCircle className="spin" size={20}/>טוענים את הרשימה המשפחתית…</p>:!snapshot?<p className="shopping-empty">הרשימה אינה זמינה כרגע. אפשר לנסות שוב באמצעות טעינה מחדש.</p>:<>
    <ShoppingPhotoImport categories={shoppingCategories} onCreateCategory={createCategory} person={person} busy={saving} onImport={async items=>{
     if(!snapshotRef.current)return false;
     const confirmed=confirmShoppingAddition(snapshotRef.current.shopping,{type:'shopping_import',items},message=>window.confirm(message));
     if(!confirmed)return null;
     return await actApproved(confirmed)?confirmed.items!.length:false;
    }}/>
    <div className={`shopping-layout ${showAdd?'is-adding':''}`}><div className="shopping-active">
     <div className="shopping-section-heading"><h2 className="sr-only">לקנייה</h2><span role="status" className={saving?'shopping-saving':''}>{saving?<><LoaderCircle className="spin" size={14}/> שומרים…</>:error?'יש לבדוק את השמירה':<></>}</span></div>
     {items.length>0&&<details className="shopping-icon-help">
      <summary><CircleHelp size={18} aria-hidden="true"/> מה עושים האייקונים?</summary>
      <ul>
       <li><Check size={18} aria-hidden="true"/> סימון שהמוצר נקנה או ביטול הסימון</li>
       <li><MessageSquare size={18} aria-hidden="true"/> הוספה או עריכה של הערה לקנייה הזו</li>
       <li><Pencil size={18} aria-hidden="true"/> עריכת הכמות או שינוי הקטגוריה</li>
       <li><X size={18} aria-hidden="true"/> הסרת המוצר מרשימת הקניות הנוכחית</li>
       <li><ListPlus size={18} aria-hidden="true"/> הוספה לרשימה הקבועה לקניות חוזרות או הסרה ממנה</li>
      </ul>
     </details>}
     {remaining.length===0&&<p className="shopping-empty">{bought.length?'הכול נקנה':'הרשימה ריקה'}</p>}
     {Object.entries(shoppingCategories).map(([id,label])=>{
      const rows=remaining.filter(i=>byId.get(i.productId)?.category===id);return rows.length>0&&<section className="shopping-group" key={id} aria-label={label}><h3>{label}<span>{rows.length}</span></h3><ul>{rows.map(i=>renderItem(byId.get(i.productId)!,i))}</ul></section>;
     })}
     {bought.length>0&&<details className="shopping-bought"><summary><span><Check size={18}/> כבר נקנה <b>{bought.length}</b></span><ChevronDown size={18}/></summary><ul>{bought.map(i=>renderItem(byId.get(i.productId)!,i))}</ul>
      {clearConfirm?<div className="shopping-clear-confirm"><p>לנקות את המוצרים שנקנו?</p><button type="button" disabled={saving} onClick={()=>{setClearConfirm(false);void act({type:'shopping_clear_bought'});}}>ניקוי</button><button type="button" onClick={()=>setClearConfirm(false)}>ביטול</button></div>:<button type="button" className="shopping-clear" disabled={saving} onClick={()=>setClearConfirm(true)}><Trash2 size={15}/> ניקוי מוצרים שנקנו</button>}
     </details>}
    </div>{showAdd&&<aside id="shopping-add-panel" className="shopping-add-panel" aria-label="הוספת מוצרים">
     <h2 className="sr-only">הוספת מוצרים</h2>
     <ShoppingDefaults categories={shoppingCategories} onCreateCategory={createCategory} pending={saving} saveError={error} products={products} defaultProductIds={data?.defaultProductIds||[]} onSave={product=>act({type:'shopping_default_save',...product},true)} onRemove={name=>act({type:'shopping_default_remove',name},true)} onAdd={items=>act({type:'shopping_import',items,skipExisting:true},true)}/>
     <form onSubmit={submit} className="shopping-form"><label>שם המוצר<input autoFocus autoComplete="off" value={name} onChange={e=>{setName(e.target.value);setSelectedProductId(null);}} maxLength={100} required placeholder="שם המוצר"/></label>
      <div className="shopping-form-pair"><label>קטגוריה<ShoppingCategorySelect value={category} onChange={value=>{setCategory(value);setSelectedProductId(null);}} categories={{[ALL_SHOPPING_PRODUCTS]:'הכל',...shoppingCategories}} onCreate={createCategory} disabled={saving}/></label><label>כמות <small>(לא חובה)</small><input value={quantity} onChange={e=>setQuantity(e.target.value)} maxLength={SHOPPING_QUANTITY_MAX_LENGTH} placeholder="כמות"/></label></div>
      <label>הערה לקנייה זו <small>(לא חובה)</small>
       <textarea dir="auto" rows={2} value={note} onChange={event=>setNote(event.target.value)} maxLength={SHOPPING_NOTE_MAX_LENGTH}/>
      </label>
      <section className="shopping-category-products" aria-label="הצעות מהמאגר">
       {categoryProducts.length?<ul>{categoryProducts.map(product=><li key={product.id}><button type="button" aria-pressed={selectedProductId===product.id} onClick={()=>{setName(product.name);setSelectedProductId(product.id);}}>{product.name}</button></li>)}</ul>:<p className="shopping-hint" role="status">{name.trim()?'לא נמצאו מוצרים מתאימים':'אין מוצרים להצגה'}</p>}
      </section>
      <button className="shopping-primary" type="submit" disabled={adding||!name.trim()}>{adding?<LoaderCircle className="spin" size={18}/>:<Plus size={18}/>} הוספה</button>
     </form>
     <details className="shopping-catalog">
      <summary>מהמאגר <span>{catalogProducts.length}</span><ChevronDown size={17}/></summary>
      {catalogProducts.length===0?<p className="shopping-hint">המאגר ריק</p>:<>
       <label className="shopping-search"><Search size={17}/><input aria-label="חיפוש מוצר במאגר" value={search} onChange={e=>setSearch(e.target.value)} placeholder="איזה מוצר להוסיף?"/></label>
       <select aria-label="סינון המאגר לפי קטגוריה" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">כל הקטגוריות</option>{Object.entries(shoppingCategories).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
       {catalog.length===0&&<p className="shopping-hint">לא נמצאו מוצרים</p>}
       {Object.entries(shoppingCategories).map(([id,label])=>{
        const group=catalog.filter(product=>product.category===id);
        return group.length>0&&<div className="shopping-catalog-group" key={id}>
         <h3>{label}</h3>
         {group.map(product=>{
          const active=items.find(item=>item.productId===product.id&&!item.bought);
          return <div className="shopping-catalog-entry" key={product.id}>
           <div>
            <button type="button" onClick={()=>void act({type:'shopping_add',productId:product.id,skipExisting:true})} aria-label={`הוספת ${product.name} לרשימה`}>
             <span>{product.name}</span>{active?<small><Check size={14}/> ברשימה</small>:<Plus size={17}/>}
            </button>
            {moveButton(product)}{defaultButton(product)}
            <button className="shopping-remove shopping-catalog-delete" type="button" disabled={saving}
             title="הסרה ממאגר המוצרים" aria-label={`הסרת ${product.name} ממאגר המוצרים`}
             onClick={()=>setCatalogRemoval(product)}><Trash2 size={17}/></button>
           </div>
           {categoryEditor(product)}
          </div>;
         })}
        </div>;
       })}
      </>}
     </details>
    </aside>}</div>
   </>}
  </>}
  <AlertDialog open={!!catalogRemoval} onOpenChange={open=>{if(!open)setCatalogRemoval(null);}}>
   <AlertDialogContent dir="rtl">
    <AlertDialogTitle>להסיר את {catalogRemoval?.name} ממאגר המוצרים?</AlertDialogTitle>
    <AlertDialogDescription>אם המוצר נמצא ברשימת הקניות הנוכחית או ברשימה הקבועה, הוא יישאר בהן.</AlertDialogDescription>
    <AlertDialogFooter>
     <AlertDialogCancel className="min-h-11">ביטול</AlertDialogCancel>
     <AlertDialogAction variant="destructive" className="min-h-11" disabled={saving} onClick={()=>{
      setMoving(null);
      if(catalogRemoval)void act({type:'shopping_catalog_remove',productId:catalogRemoval.id});
     }}>הסרה מהמאגר</AlertDialogAction>
    </AlertDialogFooter>
   </AlertDialogContent>
  </AlertDialog>
 </section>;
}
