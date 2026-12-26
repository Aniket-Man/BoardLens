from playwright.sync_api import sync_playwright
import os,json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CV_CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 calls=[];errors=[];cloud=[]
 def handler(route):
  req=route.request
  data=req.post_data_json if req.post_data else {}
  path=req.url.split('/v1/')[1]
  calls.append((path,data))
  token={'user':{'id':'testid','email':'test@example.org'},'refresh_token':'refresh','access_token':'access','expires_at':2999999999}
  out={};status=200
  if path.startswith('verify'):
   if data['token']=='000000':status=403
   else:out=token
  if path.startswith('token'):out=token
  if path=='user':assert req.headers['authorization']=='Bearer access' and req.method=='PUT'
  if path.startswith('player_records'):
   if req.method=='GET':out=cloud
   if req.method=='POST':cloud.append(data)
  route.fulfill(status=status,json=out,headers={'Access-Control-Allow-Origin':'*'})
 def device():
  page=b.new_page(viewport={'width':360,'height':760},is_mobile=True)
  page.set_default_timeout(5500)
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('https://*.supabase.co/**',handler)
  page.goto('http://localhost:18144/')
  page.click('#toSettings')
  return page
 page=device()
 def btn(s):page.locator('#account').get_by_role('button',name=s,exact=True).click()
 def fill(s,v):page.locator('#account').get_by_label(s,exact=True).fill(v)
 def pw():
  fill('New password','correct horse');fill('Confirm password','correct horse')
 page.evaluate("localStorage.goal9='3'")
 fill('Email','test@example.org');btn('Forgot password?');btn('Email me a code')
 fill('Email code','000000');pw();btn('Save new password')
 page.get_by_text('That code is invalid',exact=False).wait_for()
 assert not any(k=='user' for k,x in calls)
 btn('Resend code');fill('Email code','12345678');pw();btn('Save new password')
 page.get_by_text('Password updated.',exact=False).wait_for()
 assert sum(k=='user' for k,x in calls)==1
 btn('Create account');fill('Password','correct horse');fill('Confirm password','correct horse');btn('Create account')
 fill('Email code','123456');btn('Verify email')
 page.wait_for_function("localStorage.owner9==='testid'")
 page.wait_for_timeout(600)
 page.click('#toSettings');page.get_by_text('Last sync',exact=False).wait_for()
 assert not page.evaluate('localStorage.goal9')
 page.evaluate("""async()=>{let {store}=await import('./archive.mjs');await store('attempt:sample',{attempt:'sample',id:'P1',time:1,result:'solved'})}""")
 btn('Sync now');page.get_by_text('Games and training synced.').wait_for()
 assert len(cloud)==1
 btn('Sign out');page.wait_for_function("localStorage.owner9===''")
 assert page.evaluate('localStorage.goal9')=='3'
 page=device()
 fill('Email','test@example.org');fill('Password','correct horse');btn('Sign in')
 page.wait_for_function("localStorage.owner9==='testid'");page.wait_for_timeout(800)
 assert page.evaluate("async()=>!!await (await import('./archive.mjs')).store('attempt:sample')")
 assert not errors,errors
 print('Signup, login, rejected and valid OTP, resend, reset, guest restore and second-device attempt sync passed with mock Auth and REST')
