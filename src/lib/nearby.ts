// Which states count as "nearby" when a student is open to those too: the ones that share a border with a home state.
const N: Record<string, string> = {
  'Andhra Pradesh': 'Telangana,Karnataka,Tamil Nadu,Odisha,Chhattisgarh', 'Arunachal Pradesh': 'Assam,Nagaland', Assam: 'Arunachal Pradesh,Nagaland,Manipur,Mizoram,Tripura,Meghalaya,West Bengal',
  Bihar: 'Uttar Pradesh,Jharkhand,West Bengal', Chandigarh: 'Punjab,Haryana,Himachal Pradesh,Delhi', Chhattisgarh: 'Madhya Pradesh,Maharashtra,Telangana,Andhra Pradesh,Odisha,Jharkhand,Uttar Pradesh',
  'Dadra and Nagar Haveli and Daman and Diu': 'Gujarat,Maharashtra', Delhi: 'Haryana,Uttar Pradesh', Goa: 'Maharashtra,Karnataka', Gujarat: 'Rajasthan,Madhya Pradesh,Maharashtra,Dadra and Nagar Haveli and Daman and Diu',
  Haryana: 'Delhi,Punjab,Chandigarh,Himachal Pradesh,Uttar Pradesh,Rajasthan', 'Himachal Pradesh': 'Punjab,Chandigarh,Haryana,Uttarakhand,Jammu and Kashmir', 'Jammu and Kashmir': 'Himachal Pradesh,Punjab,Ladakh',
  Jharkhand: 'Bihar,West Bengal,Odisha,Chhattisgarh,Uttar Pradesh', Karnataka: 'Maharashtra,Goa,Kerala,Tamil Nadu,Andhra Pradesh,Telangana', Kerala: 'Karnataka,Tamil Nadu', Ladakh: 'Jammu and Kashmir,Himachal Pradesh',
  'Madhya Pradesh': 'Uttar Pradesh,Rajasthan,Gujarat,Maharashtra,Chhattisgarh', Maharashtra: 'Gujarat,Madhya Pradesh,Chhattisgarh,Telangana,Karnataka,Goa', Manipur: 'Nagaland,Assam,Mizoram', Meghalaya: 'Assam',
  Mizoram: 'Assam,Manipur,Tripura', Nagaland: 'Assam,Arunachal Pradesh,Manipur', Odisha: 'West Bengal,Jharkhand,Chhattisgarh,Andhra Pradesh', Pondicherry: 'Tamil Nadu,Kerala', Punjab: 'Haryana,Chandigarh,Himachal Pradesh,Rajasthan,Jammu and Kashmir',
  Rajasthan: 'Punjab,Haryana,Uttar Pradesh,Madhya Pradesh,Gujarat', Sikkim: 'West Bengal', 'Tamil Nadu': 'Kerala,Karnataka,Andhra Pradesh,Pondicherry', Telangana: 'Maharashtra,Chhattisgarh,Andhra Pradesh,Karnataka',
  Tripura: 'Assam,Mizoram', 'Uttar Pradesh': 'Uttarakhand,Delhi,Haryana,Rajasthan,Madhya Pradesh,Chhattisgarh,Jharkhand,Bihar', Uttarakhand: 'Uttar Pradesh,Himachal Pradesh', 'West Bengal': 'Bihar,Jharkhand,Odisha,Sikkim,Assam',
};
export const nearbyStates = (homes: string[]) => [...new Set(homes.flatMap((s) => (N[s] ?? '').split(',').filter(Boolean)))].filter((s) => !homes.includes(s));
