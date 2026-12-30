'use client';
import Image from "next/image";   
import { useState, useEffect,use } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import Link from "next/link";
import Script from 'next/script';

export default function CheckoutPage({ params }: { params: Promise<{ art_id: string }> }) {
  const router = useRouter();
  const resolvedParams = use(params); 
  const art_id = resolvedParams.art_id;

  const [artwork, setArtwork] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Form State
  const [buyerName, setBuyerName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');   
  const [customerId, setCustomerId] = useState<number | null>(null);
  
  useEffect(() => {
    async function checkAuth() {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/auth/login');
        return;
      }

      // Fetch customer_id + name from the `customer` table
      const { data: customerData, error } = await supabase
        .from('customer')
        .select('customer_id, first_name, last_name')
        .eq('email', session.user.email)
        .single();

      if (customerData) {
        setCustomerId(customerData.customer_id);

        // Combine first & last name and auto-fill the Full Name field
        const fullName = `${customerData.first_name || ''} ${customerData.last_name || ''}`.trim();
        if (fullName) setBuyerName(fullName);

        // Auto-fill the E-mail field too
        if (session.user.email) setEmail(session.user.email);
      } else {
        console.error('Customer profile not found:', error);
      }
    }

    checkAuth();
  }, [router]);
  

  useEffect(() => {
    async function checkAuth() {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/auth/login');
        return;
      }

      // Fetch the matching customer_id from the `customer` table
      const { data: customerData, error } = await supabase
        .from('customer')
        .select('customer_id')
        .eq('email', session.user.email)
        .single();

      if (customerData) {
        setCustomerId(customerData.customer_id);
        // Optional: auto-fill the email input for convenience!
        if (!email && session.user.email) setEmail(session.user.email);
      } else {
        console.error('Customer profile not found:', error);
      }
    }

    checkAuth();
  }, [router]);

  
  useEffect(() => {
    async function loadArtwork() {
      const { data } = await supabase
        .from('artwork')
        .select('*')
        .eq('art_id', art_id)
        .single();
      
      if (data) setArtwork(data);
      setLoading(false);
    }
    loadArtwork();
  }, [art_id]);


  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!customerId) {
      alert('Could not identify your customer account. Please log in again.');
      return;
    }    
    const orderData = {
      art_id: artwork.art_id,
      customer_id: customerId,
      buyer_name: buyerName,
      address: address,
      phone: phone,
      email: email,
      postal_code: postalCode,
      city: city,
      total_amount: artwork.price,
      status: 'Pending',
    };

    try {
      
      const { data, error } = await supabase
        .from('orders')
        .insert([orderData])
        .select();

      if (error) throw error;

      console.log("Database insert successful! Triggering PayHere...", data);

      const hashResponse = await fetch('/api/payhere-hash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: data[0].order_id,
          amount: artwork.price,
          currency: "LKR"
        })
      });
      const hashData = await hashResponse.json();

    
      const payment = {
        sandbox: true,
        merchant_id: "1237631",
        return_url: "http://localhost:3000/artworks/${artwork.art_id}", 
        cancel_url: "http://localhost:3000/checkout/${artwork.art_id}", 
        notify_url: "https://plenty-pruning-dislike.ngrok-free.dev/api/payhere-notify",  //update this with ngrok rempory public url
        order_id: data[0].order_id, 
        items: artwork.title,
        amount: artwork.price.toString(), 
        currency: "LKR",
        hash: hashData.hash, 
        first_name: buyerName, 
        last_name: " ",
        email: email,
        phone: phone,
        address: address,
        city: city,
        country: "Sri Lanka"
      }; 

      // @ts-ignore
      window.payhere.onCompleted = function onCompleted(orderId) {
        console.log("Payment successful! Order:", orderId);
        // This will instantly redirect the user when the popup closes!
        router.push(`/artworks/${artwork.art_id}`); 
      };

      // @ts-ignore
      window.payhere.onDismissed = function onDismissed() {
        console.log("Payment popup closed by user");
      };

      // @ts-ignore
      window.payhere.onError = function onError(error) {
        console.error("PayHere Error:", error);
        alert("Payment failed. Please try again.");
      };       

      // @ts-ignore
      window.payhere.startPayment(payment);

    } catch (error) {
      console.error("Error saving order:", error);
      alert("Failed to place order. Please try again.");
    }
  };
  
  return (
    <>
    <Script src="https://www.payhere.lk/lib/payhere.js" strategy="afterInteractive" />
    <div className="container mx-auto p-1 max-w-6xl">
      <div className="flex items-center justify-between mb-8 border-b border-gray-200 pb-4">
      <button 
          onClick={() => router.back()} 
          className="flex items-center text-blue-600 font-bold hover:text-blue-800 transition cursor-pointer"
        >
          <span className="mr-2 text-xl">←</span> Back
        </button>

        <Link href="/">       
        <div className="flex item-center gap-2  items-center">
       <Image 
                  src="/assets/images/logo.png" 
                  alt="ArtVault Logo" 
                  width={48} 
                  height={48} 
                  className="object-contain"
                  priority
                />

        <div className="text-xl font-extrabold tracking-widest text-gray-800">
          ART<span className="text-blue-600">VAULT</span>
        </div>
        </div>
        </Link>
     
      </div>


      <h1 className="text-3xl font-bold mb-8">Secure Checkout</h1>
      

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
        
        
         <div>
          <h2 className="text-xl font-bold mb-4 border-b pb-2">Shipping Details</h2>
          <form onSubmit={handlePlaceOrder} className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Full Name</label>
              <input 
                required
                type="text" 
                value={buyerName}
                placeholder='A B Saman Perera'
                onChange={(e) => setBuyerName(e.target.value)}
                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:ring-2 focus:ring-blue-600"
              />
            </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Mobile Number</label>
              <input 
                required
                type="tel" 
                value={phone}
                placeholder='0771234567'
                onChange={(e) => setPhone(e.target.value)}
                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">E-mail</label>
              <input 
                required
                type="email" 
                value={email}
                placeholder='you@gmail.com'
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:ring-2 focus:ring-blue-600"
              />
            </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">City</label>
              <input 
                required
                type="text" 
                value={city}
                placeholder='Colombo'
                onChange={(e) => setCity(e.target.value)}
                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:ring-2 focus:ring-blue-600"
              />
            </div>
            
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Postal Code</label>
              <input 
                required
                type="text" 
                value={postalCode}
                placeholder='00100'
                onChange={(e) => setPostalCode(e.target.value)}
                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:ring-2 focus:ring-blue-600"
              />
            </div>
            </div>

             <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Street Address</label>
              <textarea
                required
                rows={3}
                value={address}
                placeholder='No. 123, Main Street'
                onChange={(e) => setAddress(e.target.value)}
                className="w-full border border-gray-300 px-4 py-2 rounded-md focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button 
              type="submit"
              className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 transition mt-6"
            >
              Confirm Order
            </button>
          </form>
        </div> 

        
        <div className="bg-gray-50 p-6 rounded-lg border border-gray-200 h-fit">
          <h2 className="text-xl font-bold mb-4 border-b pb-2">Order Summary</h2>
          
          <div className="flex gap-4 mb-4">
            <img 
              src={artwork?.image_path} 
               alt={artwork?.title}  
              className="w-24 h-24 object-cover rounded-md"
            />
            <div>
               <h3 className="font-bold text-lg">{artwork?.title}</h3> 
              <p className="text-gray-500 text-sm">Art ID: {artwork?.art_id}</p>
            </div>
          </div>

          <div className="flex justify-between border-t pt-4 font-bold text-xl">
            <span>Total:</span>
            <span>{artwork?.price}.00 LKR</span>
          </div>
          
          <p className="text-xs text-gray-400 mt-4 text-center">
            Secure transaction simulated with payhere sandbox. No real payment is processed in this demo.
          </p>
        </div> 

      </div>
    </div>
    </>
  );
}