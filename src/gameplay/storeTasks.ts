export const STORE_TASKS = [
  {title:'Chiên Famichiki',subtitle:'Vớt ra đúng lúc vàng giòn',icon:'♨',done:'Mẻ Famichiki mới đã sẵn sàng!'},
  {title:'Xếp Onigiri',subtitle:'Đặt mỗi vị vào đúng nhãn trên kệ',icon:'△',done:'Kệ onigiri đã đầy. Nhìn thích thật!'},
  {title:'Giúp khách hàng',subtitle:'Chào, tính đúng món, tiễn khách',icon:'♡',done:'Khách ra về với một nụ cười.'},
] as const;

export const FRY_ZONE = {start:0.62,end:0.82} as const;
export type FryResult = 'raw' | 'perfect' | 'burnt';
export function judgeFry(progress:number):FryResult {
  return progress<FRY_ZONE.start?'raw':progress<=FRY_ZONE.end?'perfect':'burnt';
}

export const ONIGIRI = [
  {id:'sake',name:'Cá hồi',label:'鮭',color:'#ef9a6f'},
  {id:'tuna',name:'Cá ngừ mayo',label:'ツナマヨ',color:'#e9d6a4'},
  {id:'ume',name:'Mơ muối',label:'梅',color:'#d9677a'},
] as const;
export type OnigiriId = typeof ONIGIRI[number]['id'];
export const ONIGIRI_PER_ROW = 2;

export const SHOP_ITEMS = [
  {id:'famichiki',name:'Famichiki',icon:'♨',price:220},
  {id:'sake',name:'Onigiri cá hồi',icon:'△',price:160},
  {id:'ume',name:'Onigiri mơ muối',icon:'△',price:140},
  {id:'tea',name:'Trà xanh',icon:'◫',price:130},
] as const;
export type ShopItemId = typeof SHOP_ITEMS[number]['id'];
export const CUSTOMERS:readonly {name:string,line:string,order:readonly ShopItemId[]}[] = [
  {name:'Bác Tanaka',line:'Cho bác một Famichiki với một onigiri mơ muối nhé.',order:['famichiki','ume']},
  {name:'Chị Sato',line:'Một onigiri cá hồi và một chai trà xanh, cảm ơn em.',order:['sake','tea']},
  {name:'Cậu học sinh',line:'Famichiki với trà xanh ạ, em sắp muộn học rồi!',order:['famichiki','tea']},
];
export function orderMatches(selected:Iterable<ShopItemId>,order:readonly ShopItemId[]) {
  const picked=new Set(selected);
  return picked.size===order.length&&order.every(id=>picked.has(id));
}
export function orderTotal(order:Iterable<ShopItemId>) {
  let total=0;for(const id of order)total+=SHOP_ITEMS.find(item=>item.id===id)!.price;return total;
}
export function shuffle<T>(items:readonly T[],random=Math.random) {
  const out=[...items];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
  return out;
}
