/**
 * Authentication Credentials Database
 * Hospital Admin credentials for multi-institution system
 */

export const VALID_CREDENTIALS = {
  'HOSP-001': {
    password: 'SecurePass123!',
    hospital_name: 'Central Medical Hospital',
    region: 'North'
  },
  'HOSP-002': {
    password: 'HealthFirst456@',
    hospital_name: 'Sunrise Healthcare Centre',
    region: 'East'
  },
  'HOSP-003': {
    password: 'MediCare789#',
    hospital_name: 'Metropolitan Health Institute',
    region: 'West'
  },
  'HOSP-004': {
    password: 'CarePlus999$',
    hospital_name: 'City Medical Clinic',
    region: 'South'
  },
  'Hospital_A': {
    password: 'password123',
    hospital_name: 'Hospital Node A',
    region: 'Region A'
  },
  'Hospital_B': {
    password: 'password456',
    hospital_name: 'Hospital Node B',
    region: 'Region B'
  },
  'Hospital_C': {
    password: 'password789',
    hospital_name: 'Hospital Node C',
    region: 'Region C',
    role: 'admin'
  },
  'DOC-001': {
    password: 'doctor',
    hospital_name: 'Central Medical Hospital',
    region: 'North',
    role: 'doctor',
    hospital_id: 'HOSP-001'
  },
  'DOC-002': {
    password: 'doctor',
    hospital_name: 'Central Medical Hospital',
    region: 'North',
    role: 'doctor',
    hospital_id: 'HOSP-001'
  },
  'DOC-003': {
    password: 'doctor',
    hospital_name: 'Central Medical Hospital',
    region: 'North',
    role: 'doctor',
    hospital_id: 'HOSP-001'
  }
};

/**
 * Validate hospital credentials
 * @param {string} hospitalId - Hospital node ID
 * @param {string} password - Access key/password
 * @returns {object} - { valid: boolean, message: string, hospital: object }
 */
export function validateCredentials(hospitalId, password) {
  if (!hospitalId || !password) {
    return {
      valid: false,
      message: 'Hospital ID and Access Key are required'
    };
  }

  const credentials = VALID_CREDENTIALS[hospitalId];

  if (!credentials) {
    return {
      valid: false,
      message: `Hospital ID "${hospitalId}" not found in the federated network`
    };
  }

  if (credentials.password !== password) {
    return {
      valid: false,
      message: 'Invalid Access Key. Please check your credentials.'
    };
  }

  return {
    valid: true,
    message: 'Authentication successful',
    hospital: {
      id: credentials.hospital_id || hospitalId,
      userId: hospitalId,
      name: credentials.hospital_name,
      region: credentials.region,
      role: credentials.role || 'admin',
      timestamp: new Date().toISOString(),
      session_id: generateSessionId()
    }
  };
}

/**
 * Generate unique session ID
 */
function generateSessionId() {
  return `SESSION_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Store auth in localStorage (secure in production, would use httpOnly cookies)
 */
export function saveAuthToStorage(authData) {
  localStorage.setItem('hospital_auth', JSON.stringify(authData));
  localStorage.setItem('auth_timestamp', new Date().toISOString());
}

/**
 * Retrieve auth from localStorage
 */
export function getAuthFromStorage() {
  try {
    const authData = localStorage.getItem('hospital_auth');
    if (authData) {
      const parsed = JSON.parse(authData);
      // Validate session is not too old (24 hours)
      const timestamp = localStorage.getItem('auth_timestamp');
      const sessionAge = new Date() - new Date(timestamp);
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours
      
      if (sessionAge < maxAge) {
        return parsed;
      } else {
        clearAuthStorage();
        return null;
      }
    }
    return null;
  } catch (e) {
    console.error('Error reading auth from storage:', e);
    return null;
  }
}

/**
 * Clear auth from localStorage
 */
export function clearAuthStorage() {
  localStorage.removeItem('hospital_auth');
  localStorage.removeItem('auth_timestamp');
}