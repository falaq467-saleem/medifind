/* Sample (demo) data for the MediFind prototype.
   All pharmacies are fictional and all prices are approximate sample values in PKR. */
(function () {
  // [brand, generic, strength, form, pack, basePricePKR, prescriptionRequired, category]
  const MEDS = [
    ['Panadol', 'Paracetamol', '500mg', 'Tablet', 'Strip of 10', 35, false, 'Pain & Fever'],
    ['Panadol Extra', 'Paracetamol + Caffeine', '500mg/65mg', 'Tablet', 'Strip of 10', 48, false, 'Pain & Fever'],
    ['Calpol', 'Paracetamol', '120mg/5ml', 'Syrup', '90 ml bottle', 125, false, 'Pain & Fever'],
    ['Brufen', 'Ibuprofen', '400mg', 'Tablet', 'Strip of 10', 62, false, 'Pain & Fever'],
    ['Brufen', 'Ibuprofen', '100mg/5ml', 'Syrup', '90 ml bottle', 145, false, 'Pain & Fever'],
    ['Ponstan', 'Mefenamic Acid', '500mg', 'Tablet', 'Strip of 10', 92, false, 'Pain & Fever'],
    ['Disprin', 'Aspirin', '300mg', 'Tablet', 'Strip of 10', 25, false, 'Pain & Fever'],
    ['Loprin', 'Aspirin', '75mg', 'Tablet', 'Pack of 30', 72, false, 'Heart'],
    ['Augmentin', 'Amoxicillin + Clavulanic Acid', '625mg', 'Tablet', 'Pack of 6', 520, true, 'Antibiotic'],
    ['Augmentin', 'Amoxicillin + Clavulanic Acid', '1g', 'Tablet', 'Pack of 6', 655, true, 'Antibiotic'],
    ['Amoxil', 'Amoxicillin', '500mg', 'Capsule', 'Pack of 20', 300, true, 'Antibiotic'],
    ['Velosef', 'Cefradine', '500mg', 'Capsule', 'Pack of 12', 425, true, 'Antibiotic'],
    ['Ciproxin', 'Ciprofloxacin', '500mg', 'Tablet', 'Pack of 10', 480, true, 'Antibiotic'],
    ['Leflox', 'Levofloxacin', '500mg', 'Tablet', 'Pack of 10', 385, true, 'Antibiotic'],
    ['Flagyl', 'Metronidazole', '400mg', 'Tablet', 'Pack of 20', 112, true, 'Antibiotic'],
    ['Septran DS', 'Co-trimoxazole', '960mg', 'Tablet', 'Pack of 10', 95, true, 'Antibiotic'],
    ['Risek', 'Omeprazole', '20mg', 'Capsule', 'Pack of 14', 285, false, 'Stomach'],
    ['Risek', 'Omeprazole', '40mg', 'Capsule', 'Pack of 14', 425, false, 'Stomach'],
    ['Nexum', 'Esomeprazole', '40mg', 'Tablet', 'Pack of 14', 455, false, 'Stomach'],
    ['Motilium', 'Domperidone', '10mg', 'Tablet', 'Pack of 30', 215, false, 'Stomach'],
    ['Gravinate', 'Dimenhydrinate', '50mg', 'Tablet', 'Strip of 10', 42, false, 'Stomach'],
    ['Peditral', 'Oral Rehydration Salts', '20.5g', 'Sachet', '1 sachet', 28, false, 'Stomach'],
    ['Glucophage', 'Metformin', '500mg', 'Tablet', 'Pack of 50', 195, true, 'Diabetes'],
    ['Glucophage', 'Metformin', '850mg', 'Tablet', 'Pack of 50', 265, true, 'Diabetes'],
    ['Amaryl', 'Glimepiride', '2mg', 'Tablet', 'Pack of 20', 425, true, 'Diabetes'],
    ['Getryl', 'Glimepiride', '2mg', 'Tablet', 'Pack of 20', 235, true, 'Diabetes'],
    ['Januvia', 'Sitagliptin', '100mg', 'Tablet', 'Pack of 14', 1890, true, 'Diabetes'],
    ['Mixtard 30/70', 'Human Insulin', '100IU/ml', 'Injection', '10 ml vial', 1250, true, 'Diabetes'],
    ['Concor', 'Bisoprolol', '5mg', 'Tablet', 'Pack of 30', 365, true, 'Heart'],
    ['Norvasc', 'Amlodipine', '5mg', 'Tablet', 'Pack of 30', 525, true, 'Heart'],
    ['Lipitor', 'Atorvastatin', '10mg', 'Tablet', 'Pack of 30', 720, true, 'Heart'],
    ['Lowplat', 'Clopidogrel', '75mg', 'Tablet', 'Pack of 10', 225, true, 'Heart'],
    ['Tenormin', 'Atenolol', '50mg', 'Tablet', 'Pack of 14', 165, true, 'Heart'],
    ['Zyrtec', 'Cetirizine', '10mg', 'Tablet', 'Strip of 10', 190, false, 'Allergy'],
    ['Softin', 'Loratadine', '10mg', 'Tablet', 'Strip of 10', 150, false, 'Allergy'],
    ['Arinac', 'Ibuprofen + Pseudoephedrine', '200mg/30mg', 'Tablet', 'Strip of 10', 98, false, 'Cold & Flu'],
    ['Ventolin', 'Salbutamol', '100mcg', 'Inhaler', '200 doses', 455, true, 'Respiratory'],
    ['Montiget', 'Montelukast', '10mg', 'Tablet', 'Pack of 14', 425, true, 'Respiratory'],
    ['CaC-1000 Plus', 'Calcium + Vitamin C', '1000mg', 'Effervescent Tablet', 'Tube of 10', 385, false, 'Vitamins'],
    ['Surbex-Z', 'Multivitamin + Zinc', 'Standard', 'Tablet', 'Pack of 30', 525, false, 'Vitamins'],
    // ---- Catalogue v2 additions (sample prices) ----
    // Pain, fever & inflammation
    ['Panadol CF', 'Paracetamol + Pseudoephedrine + Chlorpheniramine', '500mg', 'Tablet', 'Strip of 10', 60, false, 'Cold & Flu'],
    ['Calpol 6 Plus', 'Paracetamol', '250mg/5ml', 'Syrup', '60 ml bottle', 145, false, 'Pain & Fever'],
    ['Voltral', 'Diclofenac Sodium', '50mg', 'Tablet', 'Pack of 20', 140, false, 'Pain & Fever'],
    ['Voltral', 'Diclofenac Sodium', '75mg/3ml', 'Injection', '5 ampoules', 220, true, 'Pain & Fever'],
    ['Dicloran', 'Diclofenac Sodium', '50mg', 'Tablet', 'Pack of 20', 110, false, 'Pain & Fever'],
    ['Caflam', 'Diclofenac Potassium', '50mg', 'Tablet', 'Pack of 20', 230, false, 'Pain & Fever'],
    ['Naprosyn', 'Naproxen', '500mg', 'Tablet', 'Pack of 10', 190, false, 'Pain & Fever'],
    ['Synflex', 'Naproxen Sodium', '550mg', 'Tablet', 'Pack of 10', 260, false, 'Pain & Fever'],
    ['Arcoxia', 'Etoricoxib', '90mg', 'Tablet', 'Pack of 7', 520, true, 'Pain & Fever'],
    ['Celbexx', 'Celecoxib', '200mg', 'Capsule', 'Pack of 10', 350, true, 'Pain & Fever'],
    ['Mobic', 'Meloxicam', '7.5mg', 'Tablet', 'Pack of 10', 230, true, 'Pain & Fever'],
    ['Tramal', 'Tramadol', '50mg', 'Capsule', 'Pack of 10', 190, true, 'Pain & Fever'],
    ['Nuberol', 'Paracetamol + Orphenadrine', '450mg/35mg', 'Tablet', 'Pack of 20', 180, false, 'Pain & Fever'],
    ['Nuberol Forte', 'Paracetamol + Orphenadrine', '650mg/50mg', 'Tablet', 'Pack of 20', 260, false, 'Pain & Fever'],
    ['Cafergot', 'Ergotamine + Caffeine', '1mg/100mg', 'Tablet', 'Pack of 10', 180, true, 'Pain & Fever'],
    ['Imigran', 'Sumatriptan', '50mg', 'Tablet', 'Pack of 2', 480, true, 'Pain & Fever'],
    // Antibiotics
    ['Augmentin', 'Amoxicillin + Clavulanic Acid', '312.5mg/5ml', 'Suspension', '60 ml bottle', 330, true, 'Antibiotic'],
    ['Amoxil', 'Amoxicillin', '250mg/5ml', 'Suspension', '90 ml bottle', 150, true, 'Antibiotic'],
    ['Velosef', 'Cefradine', '250mg/5ml', 'Suspension', '90 ml bottle', 260, true, 'Antibiotic'],
    ['Velosef', 'Cefradine', '500mg', 'Injection', '1 vial', 220, true, 'Antibiotic'],
    ['Cefspan', 'Cefixime', '400mg', 'Capsule', 'Pack of 5', 520, true, 'Antibiotic'],
    ['Cefspan', 'Cefixime', '100mg/5ml', 'Suspension', '30 ml bottle', 330, true, 'Antibiotic'],
    ['Rocephin', 'Ceftriaxone', '1g', 'Injection', '1 vial', 650, true, 'Antibiotic'],
    ['Oxidil', 'Ceftriaxone', '1g', 'Injection', '1 vial', 420, true, 'Antibiotic'],
    ['Zinacef', 'Cefuroxime', '750mg', 'Injection', '1 vial', 560, true, 'Antibiotic'],
    ['Zinnat', 'Cefuroxime', '500mg', 'Tablet', 'Pack of 10', 1150, true, 'Antibiotic'],
    ['Klaricid', 'Clarithromycin', '500mg', 'Tablet', 'Pack of 10', 1250, true, 'Antibiotic'],
    ['Azomax', 'Azithromycin', '500mg', 'Tablet', 'Pack of 3', 350, true, 'Antibiotic'],
    ['Azomax', 'Azithromycin', '200mg/5ml', 'Suspension', '15 ml bottle', 280, true, 'Antibiotic'],
    ['Zithromax', 'Azithromycin', '250mg', 'Capsule', 'Pack of 6', 650, true, 'Antibiotic'],
    ['Erythrocin', 'Erythromycin', '250mg', 'Tablet', 'Pack of 20', 380, true, 'Antibiotic'],
    ['Vibramycin', 'Doxycycline', '100mg', 'Capsule', 'Pack of 10', 320, true, 'Antibiotic'],
    ['Novidat', 'Ciprofloxacin', '500mg', 'Tablet', 'Pack of 10', 360, true, 'Antibiotic'],
    ['Tarivid', 'Ofloxacin', '200mg', 'Tablet', 'Pack of 10', 390, true, 'Antibiotic'],
    ['Moxiget', 'Moxifloxacin', '400mg', 'Tablet', 'Pack of 5', 550, true, 'Antibiotic'],
    ['Furadantin', 'Nitrofurantoin', '100mg', 'Capsule', 'Pack of 20', 300, true, 'Antibiotic'],
    ['Flagyl', 'Metronidazole', '200mg/5ml', 'Suspension', '90 ml bottle', 140, true, 'Antibiotic'],
    ['Septran', 'Co-trimoxazole', '240mg/5ml', 'Suspension', '50 ml bottle', 110, true, 'Antibiotic'],
    ['Tanzo', 'Piperacillin + Tazobactam', '4.5g', 'Injection', '1 vial', 1450, true, 'Antibiotic'],
    ['Meronem', 'Meropenem', '1g', 'Injection', '1 vial', 3800, true, 'Antibiotic'],
    // Antifungal, antiviral & antiparasitic
    ['Diflucan', 'Fluconazole', '150mg', 'Capsule', '1 capsule', 260, true, 'Antifungal'],
    ['Canesten', 'Clotrimazole', '1%', 'Cream', '20 g tube', 260, false, 'Antifungal'],
    ['Daktarin', 'Miconazole', '2%', 'Oral Gel', '20 g tube', 280, false, 'Antifungal'],
    ['Lamisil', 'Terbinafine', '1%', 'Cream', '15 g tube', 450, false, 'Antifungal'],
    ['Nizoral', 'Ketoconazole', '2%', 'Shampoo', '100 ml bottle', 650, false, 'Antifungal'],
    ['Zovirax', 'Acyclovir', '400mg', 'Tablet', 'Pack of 25', 1200, true, 'Antiviral'],
    ['Zovirax', 'Acyclovir', '5%', 'Cream', '10 g tube', 450, false, 'Antiviral'],
    ['Vermox', 'Mebendazole', '100mg', 'Tablet', 'Pack of 6', 90, false, 'Antiparasitic'],
    ['Zentel', 'Albendazole', '400mg', 'Tablet', '1 tablet', 85, false, 'Antiparasitic'],
    ['Alinia', 'Nitazoxanide', '500mg', 'Tablet', 'Pack of 6', 650, true, 'Antiparasitic'],
    ['Coartem', 'Artemether + Lumefantrine', '20mg/120mg', 'Tablet', 'Pack of 24', 650, true, 'Antiparasitic'],
    ['Lotrix', 'Permethrin', '5%', 'Cream', '30 g tube', 350, false, 'Skin'],
    // Stomach & digestion
    ['Gaviscon', 'Sodium Alginate + Antacid', 'Standard', 'Suspension', '150 ml bottle', 420, false, 'Stomach'],
    ['Mucaine', 'Oxethazaine + Antacid', 'Standard', 'Suspension', '120 ml bottle', 260, false, 'Stomach'],
    ['Famot', 'Famotidine', '40mg', 'Tablet', 'Pack of 10', 180, false, 'Stomach'],
    ['Esso', 'Esomeprazole', '20mg', 'Capsule', 'Pack of 14', 350, false, 'Stomach'],
    ['Nexum', 'Esomeprazole', '20mg', 'Tablet', 'Pack of 14', 320, false, 'Stomach'],
    ['Pantra', 'Pantoprazole', '40mg', 'Tablet', 'Pack of 14', 380, false, 'Stomach'],
    ['Buscopan', 'Hyoscine Butylbromide', '10mg', 'Tablet', 'Pack of 20', 230, false, 'Stomach'],
    ['Colofac', 'Mebeverine', '135mg', 'Tablet', 'Pack of 30', 650, false, 'Stomach'],
    ['Imodium', 'Loperamide', '2mg', 'Capsule', 'Pack of 6', 120, false, 'Stomach'],
    ['Lomotil', 'Diphenoxylate + Atropine', '2.5mg', 'Tablet', 'Pack of 20', 180, true, 'Stomach'],
    ['Duphalac', 'Lactulose', '3.35g/5ml', 'Syrup', '120 ml bottle', 380, false, 'Stomach'],
    ['Dulcolax', 'Bisacodyl', '5mg', 'Tablet', 'Pack of 30', 180, false, 'Stomach'],
    ['Enterogermina', 'Bacillus clausii', '2 billion/5ml', 'Oral Suspension', '10 vials', 1100, false, 'Stomach'],
    ['Smecta', 'Diosmectite', '3g', 'Sachet', '10 sachets', 450, false, 'Stomach'],
    ['Zincat', 'Zinc Sulfate', '20mg/5ml', 'Syrup', '60 ml bottle', 95, false, 'Stomach'],
    ['Onset', 'Ondansetron', '8mg', 'Tablet', 'Pack of 10', 650, true, 'Stomach'],
    ['Zofran', 'Ondansetron', '4mg', 'Tablet', 'Pack of 10', 450, true, 'Stomach'],
    ['Maxolon', 'Metoclopramide', '10mg', 'Tablet', 'Pack of 30', 120, true, 'Stomach'],
    ['Ursofalk', 'Ursodeoxycholic Acid', '250mg', 'Capsule', 'Pack of 20', 1250, true, 'Stomach'],
    // Diabetes
    ['Glucophage', 'Metformin', '1g', 'Tablet', 'Pack of 30', 300, true, 'Diabetes'],
    ['Neodipar', 'Metformin', '500mg', 'Tablet', 'Pack of 50', 150, true, 'Diabetes'],
    ['Daonil', 'Glibenclamide', '5mg', 'Tablet', 'Pack of 30', 70, true, 'Diabetes'],
    ['Diamicron MR', 'Gliclazide', '30mg', 'Tablet', 'Pack of 30', 420, true, 'Diabetes'],
    ['Amaryl', 'Glimepiride', '4mg', 'Tablet', 'Pack of 20', 680, true, 'Diabetes'],
    ['Janumet', 'Sitagliptin + Metformin', '50mg/500mg', 'Tablet', 'Pack of 14', 1400, true, 'Diabetes'],
    ['Sitaglu', 'Sitagliptin', '50mg', 'Tablet', 'Pack of 14', 650, true, 'Diabetes'],
    ['Galvus', 'Vildagliptin', '50mg', 'Tablet', 'Pack of 28', 1450, true, 'Diabetes'],
    ['Galvus Met', 'Vildagliptin + Metformin', '50mg/850mg', 'Tablet', 'Pack of 28', 1650, true, 'Diabetes'],
    ['Jardiance', 'Empagliflozin', '10mg', 'Tablet', 'Pack of 14', 2400, true, 'Diabetes'],
    ['Forxiga', 'Dapagliflozin', '10mg', 'Tablet', 'Pack of 14', 2200, true, 'Diabetes'],
    ['Lantus', 'Insulin Glargine', '100IU/ml', 'Injection', '3 ml pen', 2950, true, 'Diabetes'],
    ['Insulatard', 'Human Insulin (NPH)', '100IU/ml', 'Injection', '10 ml vial', 1250, true, 'Diabetes'],
    ['Novorapid', 'Insulin Aspart', '100IU/ml', 'Injection', '3 ml pen', 2100, true, 'Diabetes'],
    // Heart, blood pressure & cholesterol
    ['Norvasc', 'Amlodipine', '10mg', 'Tablet', 'Pack of 30', 780, true, 'Heart'],
    ['Concor', 'Bisoprolol', '2.5mg', 'Tablet', 'Pack of 30', 290, true, 'Heart'],
    ['Inderal', 'Propranolol', '10mg', 'Tablet', 'Pack of 50', 110, true, 'Heart'],
    ['Lopressor', 'Metoprolol', '50mg', 'Tablet', 'Pack of 30', 260, true, 'Heart'],
    ['Lasix', 'Furosemide', '40mg', 'Tablet', 'Pack of 20', 70, true, 'Heart'],
    ['Aldactone', 'Spironolactone', '25mg', 'Tablet', 'Pack of 20', 260, true, 'Heart'],
    ['Natrilix SR', 'Indapamide', '1.5mg', 'Tablet', 'Pack of 30', 450, true, 'Heart'],
    ['Capoten', 'Captopril', '25mg', 'Tablet', 'Pack of 30', 190, true, 'Heart'],
    ['Zestril', 'Lisinopril', '10mg', 'Tablet', 'Pack of 28', 480, true, 'Heart'],
    ['Tritace', 'Ramipril', '5mg', 'Tablet', 'Pack of 28', 650, true, 'Heart'],
    ['Cozaar', 'Losartan', '50mg', 'Tablet', 'Pack of 30', 720, true, 'Heart'],
    ['Diovan', 'Valsartan', '80mg', 'Tablet', 'Pack of 28', 890, true, 'Heart'],
    ['Exforge', 'Amlodipine + Valsartan', '5mg/160mg', 'Tablet', 'Pack of 28', 1450, true, 'Heart'],
    ['Micardis', 'Telmisartan', '40mg', 'Tablet', 'Pack of 28', 890, true, 'Heart'],
    ['Lipiget', 'Atorvastatin', '20mg', 'Tablet', 'Pack of 10', 260, true, 'Heart'],
    ['Lipitor', 'Atorvastatin', '20mg', 'Tablet', 'Pack of 30', 1050, true, 'Heart'],
    ['Crestor', 'Rosuvastatin', '10mg', 'Tablet', 'Pack of 28', 1350, true, 'Heart'],
    ['Rovista', 'Rosuvastatin', '10mg', 'Tablet', 'Pack of 10', 350, true, 'Heart'],
    ['Plavix', 'Clopidogrel', '75mg', 'Tablet', 'Pack of 28', 2300, true, 'Heart'],
    ['Disprin CV', 'Aspirin', '100mg', 'Tablet', 'Pack of 30', 90, false, 'Heart'],
    ['Coumadin', 'Warfarin', '5mg', 'Tablet', 'Pack of 30', 260, true, 'Heart'],
    ['Xarelto', 'Rivaroxaban', '20mg', 'Tablet', 'Pack of 14', 3800, true, 'Heart'],
    ['Isordil', 'Isosorbide Dinitrate', '10mg', 'Tablet', 'Pack of 50', 150, true, 'Heart'],
    ['Angised', 'Glyceryl Trinitrate', '0.5mg', 'Tablet', 'Pack of 100', 260, true, 'Heart'],
    ['Lanoxin', 'Digoxin', '0.25mg', 'Tablet', 'Pack of 30', 90, true, 'Heart'],
    ['Entresto', 'Sacubitril + Valsartan', '50mg', 'Tablet', 'Pack of 28', 3200, true, 'Heart'],
    // Respiratory, allergy, cold & steroids
    ['Ventolin', 'Salbutamol', '2mg/5ml', 'Syrup', '120 ml bottle', 110, true, 'Respiratory'],
    ['Seretide', 'Fluticasone + Salmeterol', '250/50mcg', 'Inhaler', '60 doses', 1850, true, 'Respiratory'],
    ['Symbicort', 'Budesonide + Formoterol', '160/4.5mcg', 'Inhaler', '120 doses', 2600, true, 'Respiratory'],
    ['Pulmicort', 'Budesonide', '0.5mg/2ml', 'Nebuliser Solution', '20 respules', 2200, true, 'Respiratory'],
    ['Atrovent', 'Ipratropium', '20mcg', 'Inhaler', '200 doses', 750, true, 'Respiratory'],
    ['Montiget', 'Montelukast', '5mg', 'Chewable Tablet', 'Pack of 14', 320, true, 'Respiratory'],
    ['Singulair', 'Montelukast', '10mg', 'Tablet', 'Pack of 14', 1150, true, 'Respiratory'],
    ['Prospan', 'Ivy Leaf Extract', '35mg/5ml', 'Syrup', '100 ml bottle', 650, false, 'Cold & Flu'],
    ['Mucosolvan', 'Ambroxol', '15mg/5ml', 'Syrup', '120 ml bottle', 220, false, 'Cold & Flu'],
    ['Hydryllin', 'Diphenhydramine + Ammonium Chloride', 'Standard', 'Syrup', '120 ml bottle', 120, false, 'Cold & Flu'],
    ['Otrivin', 'Xylometazoline', '0.1%', 'Nasal Spray', '10 ml bottle', 230, false, 'Cold & Flu'],
    ['Flixonase', 'Fluticasone', '50mcg', 'Nasal Spray', '120 doses', 950, true, 'Allergy'],
    ['Avamys', 'Fluticasone Furoate', '27.5mcg', 'Nasal Spray', '120 doses', 1450, true, 'Allergy'],
    ['Telfast', 'Fexofenadine', '120mg', 'Tablet', 'Pack of 10', 350, false, 'Allergy'],
    ['Telfast', 'Fexofenadine', '180mg', 'Tablet', 'Pack of 10', 450, false, 'Allergy'],
    ['Rigix', 'Cetirizine', '10mg', 'Tablet', 'Pack of 10', 110, false, 'Allergy'],
    ['Xyzal', 'Levocetirizine', '5mg', 'Tablet', 'Pack of 10', 260, false, 'Allergy'],
    ['Avil', 'Pheniramine', '25mg', 'Tablet', 'Pack of 30', 60, false, 'Allergy'],
    ['Phenergan', 'Promethazine', '5mg/5ml', 'Syrup', '120 ml bottle', 95, false, 'Allergy'],
    ['Deltacortril', 'Prednisolone', '5mg', 'Tablet', 'Pack of 100', 280, true, 'Steroids'],
    ['Medrol', 'Methylprednisolone', '4mg', 'Tablet', 'Pack of 30', 650, true, 'Steroids'],
    ['Decadron', 'Dexamethasone', '0.5mg', 'Tablet', 'Pack of 30', 90, true, 'Steroids'],
    ['Solu-Cortef', 'Hydrocortisone', '100mg', 'Injection', '1 vial', 350, true, 'Steroids'],
    // Vitamins & minerals
    ['Neurobion', 'Vitamin B1 + B6 + B12', 'Standard', 'Tablet', 'Pack of 30', 360, false, 'Vitamins'],
    ['Neurobion', 'Vitamin B1 + B6 + B12', 'Standard', 'Injection', '3 ampoules', 300, false, 'Vitamins'],
    ['Indrop D', 'Cholecalciferol (Vitamin D3)', '200000IU', 'Oral Ampoule', '1 ampoule', 260, false, 'Vitamins'],
    ['Sunny D', 'Cholecalciferol (Vitamin D3)', '200000IU', 'Capsule', '1 capsule', 230, false, 'Vitamins'],
    ['Caltrate', 'Calcium + Vitamin D3', '600mg', 'Tablet', 'Pack of 30', 650, false, 'Vitamins'],
    ['Os-Cal', 'Calcium + Vitamin D', '500mg', 'Tablet', 'Pack of 30', 480, false, 'Vitamins'],
    ['Fefol', 'Iron + Folic Acid', 'Standard', 'Capsule', 'Pack of 30', 220, false, 'Vitamins'],
    ['Feroglobin', 'Iron + Multivitamin', 'Standard', 'Capsule', 'Pack of 30', 850, false, 'Vitamins'],
    ['Sangobion', 'Iron + Vitamins', 'Standard', 'Capsule', 'Pack of 20', 560, false, 'Vitamins'],
    ['Folic Acid', 'Folic Acid', '5mg', 'Tablet', 'Pack of 100', 90, false, 'Vitamins'],
    ['Centrum', 'Multivitamin + Minerals', 'Standard', 'Tablet', 'Pack of 30', 1500, false, 'Vitamins'],
    ['Vidaylin', 'Multivitamin', 'Standard', 'Syrup', '120 ml bottle', 260, false, 'Vitamins'],
    ['Becosules', 'Vitamin B Complex + Vitamin C', 'Standard', 'Capsule', 'Pack of 20', 190, false, 'Vitamins'],
    ['Evion', 'Vitamin E', '400mg', 'Capsule', 'Pack of 30', 480, false, 'Vitamins'],
    ['Methycobal', 'Mecobalamin', '500mcg', 'Tablet', 'Pack of 30', 650, false, 'Vitamins'],
    // Brain, nerves & mental health
    ['Xanax', 'Alprazolam', '0.5mg', 'Tablet', 'Pack of 30', 290, true, 'Neuro & Mental Health'],
    ['Lexotanil', 'Bromazepam', '3mg', 'Tablet', 'Pack of 30', 210, true, 'Neuro & Mental Health'],
    ['Rivotril', 'Clonazepam', '0.5mg', 'Tablet', 'Pack of 30', 190, true, 'Neuro & Mental Health'],
    ['Valium', 'Diazepam', '5mg', 'Tablet', 'Pack of 50', 120, true, 'Neuro & Mental Health'],
    ['Lexapro', 'Escitalopram', '10mg', 'Tablet', 'Pack of 14', 520, true, 'Neuro & Mental Health'],
    ['Prozac', 'Fluoxetine', '20mg', 'Capsule', 'Pack of 14', 380, true, 'Neuro & Mental Health'],
    ['Zoloft', 'Sertraline', '50mg', 'Tablet', 'Pack of 30', 820, true, 'Neuro & Mental Health'],
    ['Tryptanol', 'Amitriptyline', '25mg', 'Tablet', 'Pack of 30', 90, true, 'Neuro & Mental Health'],
    ['Lyrica', 'Pregabalin', '75mg', 'Capsule', 'Pack of 14', 850, true, 'Neuro & Mental Health'],
    ['Gabica', 'Pregabalin', '75mg', 'Capsule', 'Pack of 14', 420, true, 'Neuro & Mental Health'],
    ['Neurontin', 'Gabapentin', '300mg', 'Capsule', 'Pack of 10', 350, true, 'Neuro & Mental Health'],
    ['Tegral', 'Carbamazepine', '200mg', 'Tablet', 'Pack of 30', 180, true, 'Neuro & Mental Health'],
    ['Epival', 'Divalproex Sodium', '500mg', 'Tablet', 'Pack of 30', 650, true, 'Neuro & Mental Health'],
    ['Keppra', 'Levetiracetam', '500mg', 'Tablet', 'Pack of 30', 1350, true, 'Neuro & Mental Health'],
    ['Epanutin', 'Phenytoin', '100mg', 'Capsule', 'Pack of 100', 260, true, 'Neuro & Mental Health'],
    ['Stemetil', 'Prochlorperazine', '5mg', 'Tablet', 'Pack of 50', 150, true, 'Neuro & Mental Health'],
    ['Risperdal', 'Risperidone', '2mg', 'Tablet', 'Pack of 20', 650, true, 'Neuro & Mental Health'],
    ['Zyprexa', 'Olanzapine', '10mg', 'Tablet', 'Pack of 28', 1800, true, 'Neuro & Mental Health'],
    // Thyroid, hormones, women's & men's health
    ['Euthyrox', 'Levothyroxine', '50mcg', 'Tablet', 'Pack of 100', 290, true, 'Thyroid & Hormones'],
    ['Neo-Mercazole', 'Carbimazole', '5mg', 'Tablet', 'Pack of 100', 520, true, 'Thyroid & Hormones'],
    ['Duphaston', 'Dydrogesterone', '10mg', 'Tablet', 'Pack of 20', 1350, true, "Women's Health"],
    ['Primolut N', 'Norethisterone', '5mg', 'Tablet', 'Pack of 30', 420, true, "Women's Health"],
    ['Clomid', 'Clomiphene', '50mg', 'Tablet', 'Pack of 10', 350, true, "Women's Health"],
    ['Proscar', 'Finasteride', '5mg', 'Tablet', 'Pack of 28', 1350, true, 'Urology'],
    ['Flomax', 'Tamsulosin', '0.4mg', 'Capsule', 'Pack of 20', 850, true, 'Urology'],
    ['Ural', 'Urinary Alkaliniser (Sodium Citrate)', 'Standard', 'Effervescent Granules', '1 sachet', 30, false, 'Urology'],
    // Skin, eye & ear
    ['Betnovate', 'Betamethasone', '0.1%', 'Cream', '20 g tube', 140, true, 'Skin'],
    ['Betnovate-N', 'Betamethasone + Neomycin', '0.1%', 'Cream', '20 g tube', 160, true, 'Skin'],
    ['Dermovate', 'Clobetasol', '0.05%', 'Cream', '20 g tube', 260, true, 'Skin'],
    ['Hydrozole', 'Hydrocortisone + Clotrimazole', '1%', 'Cream', '15 g tube', 230, false, 'Skin'],
    ['Fucidin', 'Fusidic Acid', '2%', 'Cream', '15 g tube', 350, false, 'Skin'],
    ['Bactroban', 'Mupirocin', '2%', 'Ointment', '15 g tube', 520, false, 'Skin'],
    ['Polyfax', 'Polymyxin B + Bacitracin', 'Standard', 'Ointment', '20 g tube', 180, false, 'Skin'],
    ['Benzac AC', 'Benzoyl Peroxide', '5%', 'Gel', '40 g tube', 650, false, 'Skin'],
    ['Differin', 'Adapalene', '0.1%', 'Gel', '30 g tube', 950, false, 'Skin'],
    ['Tobradex', 'Tobramycin + Dexamethasone', '0.3%/0.1%', 'Eye Drops', '5 ml bottle', 450, true, 'Eye & Ear'],
    ['Vigamox', 'Moxifloxacin', '0.5%', 'Eye Drops', '5 ml bottle', 750, true, 'Eye & Ear'],
    ['Refresh Tears', 'Carboxymethylcellulose', '0.5%', 'Eye Drops', '15 ml bottle', 550, false, 'Eye & Ear'],
    ['Otosporin', 'Polymyxin + Neomycin + Hydrocortisone', 'Standard', 'Ear Drops', '5 ml bottle', 350, true, 'Eye & Ear'],
    // Other
    ['Xenical', 'Orlistat', '120mg', 'Capsule', 'Pack of 42', 4500, true, 'Other'],
    ['Zyloric', 'Allopurinol', '100mg', 'Tablet', 'Pack of 50', 210, true, 'Other'],
    ['Goutnil', 'Colchicine', '0.5mg', 'Tablet', 'Pack of 50', 250, true, 'Other'],
    ['Fosamax', 'Alendronate', '70mg', 'Tablet', 'Pack of 4', 850, true, 'Other'],
    ['Normal Saline', 'Sodium Chloride', '0.9%', 'Infusion', '1000 ml bottle', 190, true, 'Other'],
    ['Dextrose', 'Dextrose', '5%', 'Infusion', '1000 ml bottle', 190, true, 'Other'],
  ];
  // Bump when medicines are added so browsers with saved demo data receive them too.
  window.CATALOG_VERSION = 2;

  // Fictional pharmacies around Islamabad / Rawalpindi (sample locations)
  const PHARMS = [
    ['Green Cross Pharmacy', 'F-7 Markaz, Jinnah Super', 'Islamabad', 33.7207, 73.0560, true, 100, 2000, '8:00 AM - 12:00 AM'],
    ['Care Plus Pharmacy', 'G-9 Markaz (Karachi Company)', 'Islamabad', 33.6938, 73.0300, true, 80, 1500, '9:00 AM - 11:00 PM'],
    ['City Health Pharmacy', 'Blue Area, Jinnah Avenue', 'Islamabad', 33.7100, 73.0640, true, 120, 2500, 'Open 24 hours'],
    ['Sehat Medical Store', 'I-8 Markaz', 'Islamabad', 33.6680, 73.0760, true, 70, 1500, '9:00 AM - 11:00 PM'],
    ['Life Line Pharmacy', 'G-11 Markaz', 'Islamabad', 33.6680, 72.9980, true, 60, 1200, '8:00 AM - 1:00 AM'],
    ['Rehmat Pharmacy', 'E-11/2 Markaz', 'Islamabad', 33.6975, 72.9750, false, 0, 0, '10:00 AM - 10:00 PM'],
    ['Al-Noor Pharmacy', 'F-10 Markaz', 'Islamabad', 33.6950, 73.0130, true, 90, 2000, 'Open 24 hours'],
    ['MediCare Chemists', 'Saddar, Bank Road', 'Rawalpindi', 33.5980, 73.0490, true, 100, 2000, '9:00 AM - 11:30 PM'],
    ['Wellness Pharmacy', 'G-13 Markaz', 'Islamabad', 33.6510, 72.9660, true, 50, 1000, '9:00 AM - 12:00 AM'],
    ['Family Pharmacy', 'Bahria Town Phase 4, Civic Center', 'Rawalpindi', 33.5260, 73.0960, true, 150, 3000, 'Open 24 hours'],
  ];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Fictional drug sale licence numbers for the sample pharmacies
  window.sampleLicense = function (city, i) {
    return (city === 'Rawalpindi' ? 'RWP' : 'ICT') + '-DSL-' + (2021 + (i % 4)) + '-' + String(1043 + i * 117).padStart(5, '0');
  };

  window.buildSeed = function () {
    const rnd = mulberry32(20261128);
    const now = Date.now();
    const medicines = MEDS.map((m, i) => ({
      id: 'm' + (i + 1), brand: m[0], generic: m[1], strength: m[2], form: m[3], pack: m[4],
      rx: m[6], category: m[7],
    }));
    const pharmacies = PHARMS.map((p, i) => ({
      id: 'ph' + (i + 1), name: p[0], address: p[1], city: p[2], lat: p[3], lng: p[4],
      deliveryAvailable: p[5], deliveryCharge: p[6], freeDeliveryAbove: p[7], hours: p[8],
      phone: '051-' + String(5550100 + i * 37).slice(0, 7), owner: 'Sample Owner',
      licenseNo: window.sampleLicense(p[2], i),
      status: 'approved', sample: true, createdAt: now,
      ...window.makePassword('demo1234'), // demo login: licence number + "demo1234"
    }));
    const inventory = [];
    pharmacies.forEach((p) => {
      medicines.forEach((m, i) => {
        if (rnd() < 0.8) {
          const base = MEDS[i][5];
          const price = Math.round(base * (0.92 + rnd() * 0.18));
          const r = rnd();
          const stock = r < 0.7 ? 5 + Math.floor(rnd() * 75) : r < 0.85 ? 1 + Math.floor(rnd() * 4) : 0;
          inventory.push({
            pharmacyId: p.id, medicineId: m.id, price, stock,
            updatedAt: now - Math.floor(rnd() * 3 * 24 * 3600 * 1000),
          });
        }
      });
    });
    return {
      version: 1, catalogVersion: window.CATALOG_VERSION, pharmacies, medicines, inventory, orders: [], inquiries: [], notifications: [],
      admin: window.makePassword('admin@123'), // admin panel password (change it in the admin page)
    };
  };

  // Preset areas customers can choose if they don't share GPS location
  window.AREAS = [
    { label: 'NUST, H-12 Islamabad', lat: 33.6426, lng: 72.9906 },
    { label: 'F-7, Islamabad', lat: 33.7215, lng: 73.0533 },
    { label: 'G-9, Islamabad', lat: 33.6938, lng: 73.0300 },
    { label: 'Blue Area, Islamabad', lat: 33.7100, lng: 73.0640 },
    { label: 'I-8, Islamabad', lat: 33.6680, lng: 73.0760 },
    { label: 'Saddar, Rawalpindi', lat: 33.5980, lng: 73.0490 },
    { label: 'Bahria Town, Rawalpindi', lat: 33.5260, lng: 73.0960 },
  ];
})();
