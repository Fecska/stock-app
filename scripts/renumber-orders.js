// Script to renumber all orders with sequential numbers (1, 2, 3...)
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Read .env.local file
const envPath = path.join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');

let supabaseUrl = '';
let supabaseKey = '';

envContent.split('\n').forEach(line => {
  if (line.startsWith('NEXT_PUBLIC_SUPABASE_URL=')) {
    supabaseUrl = line.split('=')[1].trim();
  }
  if (line.startsWith('NEXT_PUBLIC_SUPABASE_ANON_KEY=')) {
    supabaseKey = line.split('=')[1].trim();
  }
});

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function renumberOrders() {
  console.log('🔄 Fetching all orders...');

  // Get all orders sorted by creation date
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, order_no, created_at')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('❌ Error fetching orders:', error);
    process.exit(1);
  }

  if (!orders || orders.length === 0) {
    console.log('ℹ️  No orders found');
    return;
  }

  console.log(`📊 Found ${orders.length} orders`);
  console.log('🔢 Renumbering orders...');

  // Update each order with a new sequential number
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const newOrderNo = String(i + 1);

    // Skip if already correct
    if (order.order_no === newOrderNo) {
      console.log(`✓ Order ${order.id}: Already #${newOrderNo} - Skipped`);
      successCount++;
      continue;
    }

    const { error: updateError } = await supabase
      .from('orders')
      .update({ order_no: newOrderNo })
      .eq('id', order.id);

    if (updateError) {
      console.error(`❌ Order ${order.id}: Failed to update - ${updateError.message}`);
      errorCount++;
    } else {
      console.log(`✓ Order ${order.id}: ${order.order_no} → #${newOrderNo}`);
      successCount++;
    }
  }

  console.log('\n✅ Renumbering complete!');
  console.log(`   Success: ${successCount}`);
  console.log(`   Errors: ${errorCount}`);
  console.log(`   Total: ${orders.length}`);
}

renumberOrders()
  .then(() => {
    console.log('\n🎉 All done!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n❌ Unexpected error:', err);
    process.exit(1);
  });
