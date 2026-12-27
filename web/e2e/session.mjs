import {request} from '@playwright/test'
export default async function setup(){
 const url='http://127.0.0.1:18421'
 const c=await request.newContext({baseURL:url})
 const r=await c.post('/api/v1/login',{data:{password:process.env.MAGYARUL_TEST_SECRET},headers:{Origin:url}})
 if(!r.ok())throw Error('Fixture login failed '+r.status())
 await c.storageState({path:process.env.MAGYARUL_TEST_DATA+'/fixture.json'})
 await c.dispose()
}
