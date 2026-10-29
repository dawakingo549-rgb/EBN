-- ==========================================
-- 1. PROFILES TABLE POLICIES
-- ==========================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles are viewable by authenticated users"
ON public.profiles FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

-- Protects the 'role' column so users cannot make themselves 'Admin'
-- Assumes capitalized roles: Client, Technician, Admin
CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (
  auth.uid() = id 
  AND (role IS NOT DISTINCT FROM (SELECT role FROM public.profiles WHERE id = auth.uid()))
);


-- ==========================================
-- 2. NOTIFICATIONS TABLE POLICIES
-- ==========================================
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (auth.uid() = recipient_id);

CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
TO authenticated
USING (auth.uid() = recipient_id)
WITH CHECK (auth.uid() = recipient_id);

CREATE POLICY "Users can delete their own notifications"
ON public.notifications FOR DELETE
TO authenticated
USING (auth.uid() = recipient_id);

CREATE POLICY "Authenticated users can create notifications"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (true);


-- ==========================================
-- 3. BOOKINGS TABLE POLICIES (Gaps fixed)
-- ==========================================
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Admins get full management power using the existing helper function[cite: 4]
CREATE POLICY "Admins have full access to bookings"
ON public.bookings FOR ALL
TO authenticated
USING (is_admin());

-- Allow authenticated users/clients to view and create bookings
CREATE POLICY "Authenticated users can view bookings"
ON public.bookings FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Authenticated users can create bookings"
ON public.bookings FOR INSERT
TO authenticated
WITH CHECK (true);

-- FIX: Added missing UPDATE policy so clients/technicians can change status or update bookings[cite: 5]
CREATE POLICY "Authenticated users can update bookings"
ON public.bookings FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);


-- ==========================================
-- 4. BOOKING_MESSAGES TABLE POLICIES (Gaps fixed)
-- ==========================================
ALTER TABLE public.booking_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view booking messages"
ON public.booking_messages FOR SELECT
TO authenticated
USING (true);

-- FIX: Added missing INSERT policy so messaging actually works from the app[cite: 5]
CREATE POLICY "Authenticated users can create booking messages"
ON public.booking_messages FOR INSERT
TO authenticated
WITH CHECK (true);