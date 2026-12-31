import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, LoadingView, useAuth } from './src/components';
import { colors } from './src/config';
import { DossierDetailScreen, DossierFormScreen, DossiersScreen } from './src/screens/DossierScreens';
import { DashboardScreen, LoginScreen, ProfileScreen, RequestsScreen } from './src/screens/MainScreens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { user } = useAuth();
  const isCustomer = user?.role === 'customer';
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: '#FFFFFF',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ color, size }) => {
          const map: Record<string, keyof typeof Ionicons.glyphMap> = {
            Dashboard: 'grid-outline',
            Dossiers: 'folder-open-outline',
            Requests: 'mail-outline',
            Profile: 'person-outline',
          };
          return <Ionicons name={map[route.name] || 'ellipse-outline'} size={size} color={color} />;
        },
      })}
    >
      {!isCustomer && <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Tổng quan' }} />}
      {!isCustomer && <Tab.Screen name="Dossiers" component={DossiersScreen} options={{ title: 'Hồ sơ dịch' }} />}
      <Tab.Screen name="Requests" component={RequestsScreen} options={{ title: isCustomer ? 'Yêu cầu của tôi' : 'Yêu cầu KH' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Cá nhân' }} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user, bootstrapping } = useAuth();
  if (bootstrapping) return <LoadingView label="Đang khởi động DịchHồSơ..." />;
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: colors.navy }, headerTintColor: '#FFFFFF' }}>
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="DossierDetail" component={DossierDetailScreen} options={{ title: 'Chi tiết hồ sơ' }} />
            <Stack.Screen name="DossierForm" component={DossierFormScreen} options={{ title: 'Hồ sơ dịch' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
