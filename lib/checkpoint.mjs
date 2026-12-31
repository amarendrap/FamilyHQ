import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {readBackup,fields,crypt} from './app.mjs'

// Reconstruct only the tables covered by the application backup, off the live database.
export async function rehearse(context,backup){
 const copy=new DatabaseSync(':memory:')
 try {
  copy.exec(readFileSync('lib/schema.sql','utf8'))
  const saved=await readBackup(context,backup)
  if(saved.records.length!==backup.items||saved.files.length!==backup.files)throw Error('Manifest mismatch')
  let rows=0
  for(const [table,columns] of Object.entries(fields)){
   const insert=copy.prepare('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')')
   for(const row of saved[table]||[]){
    insert.run(...columns.map(k=>row[k]))
    rows++
   }
  }
  for(const file of saved.files){
   const obj=await context.env.BUCKET.get(file.path)
   if(!obj)throw Error('Missing backup file')
   await crypt(context,'file:'+file.id,await obj.arrayBuffer(),true)
  }
  if(copy.prepare('pragma integrity_check').get().integrity_check!=='ok'||copy.prepare('pragma foreign_key_check').all().length)throw Error('Invalid copy')
  return {rows,files:saved.files.length,stamp:backup.stamp}
 }finally{copy.close()}
}
