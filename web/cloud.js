// Public web app identifiers. Access to each plan is enforced by firestore.rules.
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  initializeAuth, browserSessionPersistence, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, onAuthStateChanged,
  GoogleAuthProvider, browserPopupRedirectResolver, signInWithPopup, linkWithPopup
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getFirestore, doc, collection, getDocFromServer, getDocsFromServer, onSnapshot, FieldPath, deleteField, serverTimestamp,
  updateDoc, setDoc, runTransaction
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const app=initializeApp({
  apiKey:"AIzaSyDaCg5FU_ZAHA8dN2tJWCxEkQoIF-IAhCA",
  projectId:"learnmate-study",
  authDomain:"learnmate-study.firebaseapp.com",
  appId:"1:441127112785:web:622d02cb75089e8af66870"
});
const auth=initializeAuth(app,{persistence:browserSessionPersistence});
const db=getFirestore(app);
export const session=callback=>onAuthStateChanged(auth,user=>callback(user && {uid:user.uid,email:user.email}));
export const login=(email,password)=>signInWithEmailAndPassword(auth,email,password);
export const signup=(email,password)=>createUserWithEmailAndPassword(auth,email,password);
export const reset=email=>sendPasswordResetEmail(auth,email);
export const logout=()=>signOut(auth);

// Load the popup resolver only for an explicit click. Password and guest
// sessions do not need a third-party frame.
export function hasGoogle() {
  return auth.currentUser?.providerData.some(item=>item.providerId===GoogleAuthProvider.PROVIDER_ID);
}

export function google(uid=null) {
  const provider=new GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  if(uid===null){
    if(auth.currentUser)throw new Error("Already signed in.");
    return signInWithPopup(auth,provider,browserPopupRedirectResolver);
  }
  // Linking must retain the original UID, even when the Google address differs.
  if(auth.currentUser?.uid!==uid)throw new Error("Sign in again.");
  return linkWithPopup(auth.currentUser,provider,browserPopupRedirectResolver);
}

function plans(uid) {
  if(auth.currentUser?.uid!==uid)throw new Error("Sign in again.");
  return collection(db,"users",uid,"plans");
}

export function watch(uid,receive,fail) {
  return onSnapshot(plans(uid),{includeMetadataChanges:true},snapshot=>{
    if(snapshot.metadata.hasPendingWrites) return;
    if(snapshot.metadata.fromCache) {receive(null);return;}
    const docs=snapshot.docs.map(d=>d.data()).sort((a,b)=>b.updatedAt.toMillis()-a.updatedAt.toMillis());
    receive(docs);
  },fail);
}

export async function write(uid,plan,edits) {
  const ref=doc(plans(uid),plan.id);
  if(!edits) return setDoc(ref,{...plan,updatedAt:serverTimestamp()});
  const fields=edits.flatMap(([path,value])=>[
    new FieldPath(...path),value===undefined?deleteField():value
  ]);
  return updateDoc(ref,"updatedAt",serverTimestamp(),...fields);
}

export async function readBack(uid){
  const snapshot=await getDocsFromServer(plans(uid));
  if(snapshot.metadata.hasPendingWrites || auth.currentUser?.uid!==uid)throw new Error("Not synced");
  return snapshot.docs.map(d=>({...d.data(),id:d.id}));
}

// Never overwrite a plan already imported (and possibly edited) on another device.
export async function importPlans(uid,items) {
  const refs=items.map(p=>doc(plans(uid),p.id));
  return runTransaction(db,async transaction=>{
    const existing=await Promise.all(refs.map(ref=>transaction.get(ref)));
    items.forEach((p,index)=>{
      if(!existing[index].exists()) transaction.set(refs[index],{...p,updatedAt:serverTimestamp()});
    });
  });
}
