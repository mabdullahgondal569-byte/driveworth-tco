-- 1. Users Table (Authentication & Authorization)
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Vehicles Catalog Table
CREATE TABLE vehicles (
    id SERIAL PRIMARY KEY,
    make VARCHAR(50) NOT NULL,
    model VARCHAR(80) NOT NULL,
    variant VARCHAR(80) NOT NULL,
    category VARCHAR(40) NOT NULL,
    engine_cc INT NOT NULL,
    transmission VARCHAR(30) NOT NULL,
    purchase_price_pkr BIGINT NOT NULL,
    city_kmpl DECIMAL(4,1) NOT NULL,
    highway_kmpl DECIMAL(4,1) NOT NULL,
    annual_base_maint_pkr INT NOT NULL,
    annual_dep_rate DECIMAL(4,3) NOT NULL
);

-- 3. Saved Comparisons Table (User-Specific History)
CREATE TABLE saved_comparisons (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL,
    daily_km INT NOT NULL,
    petrol_price_pkr DECIMAL(6,2) NOT NULL,
    driving_mode VARCHAR(20) NOT NULL,
    vehicle_ids INT[] NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed Realistic Pakistani Automotive Dataset (PKR)
INSERT INTO vehicles (make, model, variant, category, engine_cc, transmission, purchase_price_pkr, city_kmpl, highway_kmpl, annual_base_maint_pkr, annual_dep_rate) VALUES
('Suzuki', 'Alto', 'VXL AGS', 'Hatchback', 658, 'AGS Auto', 3045000, 18.5, 22.0, 32000, 0.055),
('Suzuki', 'Cultus', 'VXL', 'Hatchback', 998, 'Manual', 4084000, 16.0, 19.5, 38000, 0.060),
('Suzuki', 'Swift', 'GLX CVT', 'Hatchback', 1197, 'CVT Auto', 4719000, 14.5, 18.0, 48000, 0.065),
('Toyota', 'Yaris', 'ATIV X CVT 1.5', 'Sedan', 1496, 'CVT Auto', 6319000, 13.0, 16.5, 58000, 0.060),
('Honda', 'City', 'Aspire 1.5 CVT', 'Sedan', 1497, 'CVT Auto', 5849000, 12.8, 16.2, 60000, 0.065),
('Toyota', 'Corolla', 'Altis X 1.6 SE', 'Sedan', 1598, 'Auto', 7189000, 11.5, 14.8, 65000, 0.055),
('Honda', 'Civic', 'Oriel 1.5 Turbo', 'Sedan', 1498, 'CVT Auto', 8659000, 11.0, 14.5, 82000, 0.075),
('Hyundai', 'Elantra', 'GLS 2.0', 'Sedan', 1999, 'Auto', 7130000, 10.5, 14.0, 75000, 0.080),
('Kia', 'Sportage', 'Alpha', 'Crossover SUV', 1999, 'Auto', 7550000, 9.5, 12.5, 88000, 0.075),
('Haval', 'Jolion', '1.5T', 'Crossover SUV', 1497, 'DCT Auto', 8029000, 10.2, 13.2, 92000, 0.085);
