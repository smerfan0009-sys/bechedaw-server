const fetch = require('node-fetch');

async function test() {
  const baseUrl = 'http://localhost:4000';
  
  // Step 1: Log in to get session cookie
  console.log('Step 1: Logging in...');
  const signInRes = await fetch(`${baseUrl}/api/auth/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: 'admin0009@gmail.com',
      password: 'Admin@123'
    }),
    credentials: 'include'
  });
  
  console.log('Sign in status:', signInRes.status);
  
  // Step 2: Check cookies
  const cookies = signInRes.headers.get('set-cookie');
  console.log('Set-Cookie:', cookies);
  
  // Step 3: Test AI chat endpoint
  console.log('\nStep 2: Testing AI chat endpoint...');
  const chatRes = await fetch(`${baseUrl}/api/ai/chat?question=Find+products+for+me`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      // Cookie will be sent with credentials: 'include'
    },
    credentials: 'include'
  });
  
  const chatData = await chatRes.json();
  console.log('Chat status:', chatRes.status);
  console.log('Chat response:', JSON.stringify(chatData, null, 2));
}

test().catch(e => console.error('Error:', e));
