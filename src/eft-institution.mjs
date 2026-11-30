// Match EFT report identity only to the selected institution. No demo aliases.
export function normalizeInstitutionName(name){
 return String(name??'').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim().replace(/\s+/g,' ');
}
const hasInstitutionPhrase=(observed,expected)=>(' '+observed+' ').includes(' '+expected+' ');
export function verifyEftInstitution(reportText,configuredName){
 const expected=normalizeInstitutionName(configuredName);
 if(!expected)throw Error('Credit union name is not configured. Save the institution name in Settings before EFT balancing.');
 if(expected.length<4)throw Error('Credit union name in Settings is too short to verify EFT source identity.');
 const observed=normalizeInstitutionName(reportText);
 if(hasInstitutionPhrase(observed,expected))return expected;

 throw Error('EFT institution identity mismatch: report does not contain the credit union name configured in Settings ('+String(configuredName).trim()+'). No EFT balancing result was created.');
}
