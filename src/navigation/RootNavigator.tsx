import React, { useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { navigationRef } from './navigationRef';
import { telemetry } from '../services/telemetryService';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { T } from '../constants/tokens';
import { Icon } from '../components/ui/Icon';
import { useT } from '../i18n';

// Auth & onboarding
import { SplashScreen } from '../screens/auth/SplashScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { MobileEntryScreen } from '../screens/auth/MobileEntryScreen';
import { OTPScreen } from '../screens/auth/OTPScreen';
import { PINSetupScreen } from '../screens/auth/PINSetupScreen';
import { PINLoginScreen } from '../screens/auth/PINLoginScreen';

// Registration
import { BusinessProfileScreen } from '../screens/registration/BusinessProfileScreen';
import { UnderReviewScreen } from '../screens/registration/UnderReviewScreen';

// Public
import { PublicLandingScreen } from '../screens/public/PublicLandingScreen';

// Seller
import { SellerHomeScreen } from '../screens/seller/SellerHomeScreen';
import { MyItemsScreen } from '../screens/seller/MyItemsScreen';
import { CreateItemScreen } from '../screens/seller/CreateItemScreen';
import { ItemDetailSellerScreen } from '../screens/seller/ItemDetailSellerScreen';
import { NegotiationScreen } from '../screens/seller/NegotiationScreen';
import { BuyerRequestsListScreen } from '../screens/seller/BuyerRequestsListScreen';
import { BuyerRequestDetailScreen } from '../screens/seller/BuyerRequestDetailScreen';
import { MyProposalsScreen } from '../screens/seller/MyProposalsScreen';

// Buyer
import { BuyerHomeScreen } from '../screens/buyer/BuyerHomeScreen';
import { ItemDetailBuyerScreen } from '../screens/buyer/ItemDetailBuyerScreen';
import { PlaceBidScreen } from '../screens/buyer/PlaceBidScreen';
import { MyBidsScreen } from '../screens/buyer/MyBidsScreen';
import { MyRequestsScreen } from '../screens/buyer/MyRequestsScreen';
import { CreateRequestScreen } from '../screens/buyer/CreateRequestScreen';
import { ItemsForBidListScreen } from '../screens/buyer/ItemsForBidListScreen';
import { MyRequestDetailScreen } from '../screens/buyer/MyRequestDetailScreen';
import { DownpaymentDetailScreen } from '../screens/buyer/DownpaymentDetailScreen';
import { useAppStore } from '../store/appStore';

// Shared
import { InvoiceListScreen } from '../screens/shared/InvoiceListScreen';
import { InvoiceDetailScreen } from '../screens/shared/InvoiceDetailScreen';
import { NotificationsScreen } from '../screens/shared/NotificationsScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { LanguageScreen } from '../screens/shared/LanguageScreen';

export type RootStackParams = {
  Splash: undefined;
  PublicLanding: undefined;
  Login: undefined;
  MobileEntry: { mode?: 'login' | 'register' } | undefined;
  OTP: { phone: string; mode?: 'login' | 'register'; sentOtp?: string };
  PINSetup: { token?: string; mode?: 'login' | 'register'; phone?: string } | undefined;
  PINLogin: undefined;
  BusinessProfile: { token?: string; phone?: string; initialStep?: number } | undefined;
  RolePicker: { token?: string; phone?: string } | undefined;
  AccountType: { token?: string; phone?: string } | undefined;
  PersonalDetails: { token?: string; phone?: string } | undefined;
  BranchPicker: { token?: string; phone?: string } | undefined;
  Products: { token?: string; phone?: string } | undefined;
  RegistrationPreview: { token?: string; phone?: string } | undefined;
  UnderReview: undefined;
  SellerTabs: { screen?: string; params?: Record<string, any> } | undefined;
  BuyerTabs: { screen?: string; params?: Record<string, any> } | undefined;
  MyItems: { initialTab?: string } | undefined;
  CreateItem:
    | {
        mode?: 'create' | 'edit' | 'duplicate';
        listingId?: string;
        initialListing?: any;
      }
    | undefined;
  ItemDetailSeller: { listingId?: string; item?: any } | undefined;
  Negotiation:
    | {
        sourceType?: 1 | 2;
        sourceId?: string;
        threadId?: string;
        counterpartyName?: string;
        itemTitle?: string;
        unit?: string;
        initialPrice?: number;
        initialQuantity?: number;
      }
    | undefined;
  BuyerRequestsList: undefined;
  BuyerRequestDetail: { requestId?: string; request?: any; openProposalSheet?: boolean } | undefined;
  MyProposals: { initialTab?: string } | undefined;
  ItemDetailBuyer:
    | {
        listingId?: string;
        item?: any;
        openBidModal?: boolean;
        openBuyNowModal?: boolean;
        readOnly?: boolean;
      }
    | undefined;
  PlaceBid: undefined;
  MyBids: { initialTab?: string } | undefined;
  MyRequests: { initialTab?: string } | undefined;
  CreateRequest:
    | {
        mode?: 'create' | 'edit' | 'duplicate';
        requestId?: string;
        initialRequest?: any;
      }
    | undefined;
  ItemsForBidList: { readOnly?: boolean; initialCategoryId?: string } | undefined;
  MyRequestDetail: { requestId?: string; request?: any } | undefined;
  DownpaymentDetail: { dealId?: string; deal?: any } | undefined;
  InvoiceList: { initialTab?: string; initialSegment?: 'Downpayments' | 'Invoices' } | undefined;
  InvoiceDetail: { invoiceId?: string; invoice?: any } | undefined;
  Notifications: undefined;
  Profile: undefined;
  Language: undefined;
};

const Stack = createNativeStackNavigator<RootStackParams>();
const SellerTab = createBottomTabNavigator();
const BuyerTab = createBottomTabNavigator();

const SellerTabNavigator = () => {
  const t = useT();
  return (
    <SellerTab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: { height: 64, borderTopColor: T.hairline, backgroundColor: T.card },
        tabBarActiveTintColor: T.navy,
        tabBarInactiveTintColor: T.text3,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarLabel: t(route.name),
        tabBarIcon: ({ color }) => {
          const icons: Record<string, string> = {
            Home: 'home',
            'My Listings': 'package',
            Requests: 'search',
            Proposals: 'send',
            Invoices: 'invoice',
          };
          return <Icon name={icons[route.name] || 'home'} size={21} color={color} />;
        },
      })}
    >
      <SellerTab.Screen name="Home" component={SellerHomeScreen} />
      <SellerTab.Screen name="My Listings" component={MyItemsScreen} />
      <SellerTab.Screen name="Requests" component={BuyerRequestsListScreen} />
      <SellerTab.Screen name="Proposals" component={MyProposalsScreen} />
      <SellerTab.Screen name="Invoices" component={InvoiceListScreen} />
    </SellerTab.Navigator>
  );
};

const BuyerTabNavigator = () => {
  const t = useT();
  const dueDownpaymentsCount = useAppStore(s => s.dueDownpaymentsCount);
  return (
    <BuyerTab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: { height: 64, borderTopColor: T.hairline, backgroundColor: T.card },
        tabBarActiveTintColor: T.navy,
        tabBarInactiveTintColor: T.text3,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarLabel: t(route.name),
        tabBarIcon: ({ color }) => {
          const icons: Record<string, string> = {
            Home: 'home',
            Market: 'package',
            'My Bids': 'gavel',
            'My Requests': 'edit',
            Payments: 'invoice',
          };
          return <Icon name={icons[route.name] || 'home'} size={21} color={color} />;
        },
      })}
    >
      <BuyerTab.Screen name="Home" component={BuyerHomeScreen} />
      <BuyerTab.Screen name="Market" component={ItemsForBidListScreen} />
      <BuyerTab.Screen name="My Bids" component={MyBidsScreen} />
      <BuyerTab.Screen name="My Requests" component={MyRequestsScreen} />
      <BuyerTab.Screen
        name="Payments"
        component={InvoiceListScreen}
        options={{
          tabBarBadge: dueDownpaymentsCount > 0 ? dueDownpaymentsCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: T.danger,
            color: '#fff',
            fontSize: 10,
            fontWeight: '800',
          },
        }}
      />
    </BuyerTab.Navigator>
  );
};

export const RootNavigator = () => {
  const routeNameRef = useRef<string | undefined>(undefined);

  const trackCurrentRoute = () => {
    const current = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
    if (current && current !== routeNameRef.current) {
      routeNameRef.current = current;
      telemetry.trackScreen(current);
    }
  };

  return (
  <NavigationContainer
    ref={navigationRef}
    onReady={trackCurrentRoute}
    onStateChange={trackCurrentRoute}
  >
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="Splash" component={SplashScreen} />
      <Stack.Screen name="PublicLanding" component={PublicLandingScreen} options={{ animation: 'fade' }} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="MobileEntry" component={MobileEntryScreen} />
      <Stack.Screen name="OTP" component={OTPScreen} />
      <Stack.Screen name="PINSetup" component={PINSetupScreen} />
      <Stack.Screen name="PINLogin" component={PINLoginScreen} />
      <Stack.Screen name="BusinessProfile" component={BusinessProfileScreen} />
      <Stack.Screen name="RolePicker" component={BusinessProfileScreen} />
      <Stack.Screen name="AccountType" component={BusinessProfileScreen} />
      <Stack.Screen name="PersonalDetails" component={BusinessProfileScreen} />
      <Stack.Screen name="BranchPicker" component={BusinessProfileScreen} />
      <Stack.Screen name="Products" component={BusinessProfileScreen} />
      <Stack.Screen name="RegistrationPreview" component={BusinessProfileScreen} />
      <Stack.Screen name="UnderReview" component={UnderReviewScreen} />
      <Stack.Screen name="SellerTabs" component={SellerTabNavigator} />
      <Stack.Screen name="BuyerTabs" component={BuyerTabNavigator} />
      <Stack.Screen name="MyItems" component={MyItemsScreen} />
      <Stack.Screen name="CreateItem" component={CreateItemScreen} />
      <Stack.Screen name="ItemDetailSeller" component={ItemDetailSellerScreen} />
      <Stack.Screen name="Negotiation" component={NegotiationScreen} />
      <Stack.Screen name="BuyerRequestsList" component={BuyerRequestsListScreen} />
      <Stack.Screen name="BuyerRequestDetail" component={BuyerRequestDetailScreen} />
      <Stack.Screen name="MyProposals" component={MyProposalsScreen} />
      <Stack.Screen name="ItemDetailBuyer" component={ItemDetailBuyerScreen} />
      <Stack.Screen name="PlaceBid" component={PlaceBidScreen} />
      <Stack.Screen name="MyBids" component={MyBidsScreen} />
      <Stack.Screen name="MyRequests" component={MyRequestsScreen} />
      <Stack.Screen name="CreateRequest" component={CreateRequestScreen} />
      <Stack.Screen name="ItemsForBidList" component={ItemsForBidListScreen} />
      <Stack.Screen name="MyRequestDetail" component={MyRequestDetailScreen} />
      <Stack.Screen name="DownpaymentDetail" component={DownpaymentDetailScreen} />
      <Stack.Screen name="InvoiceList" component={InvoiceListScreen} />
      <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Language" component={LanguageScreen} />
    </Stack.Navigator>
  </NavigationContainer>
  );
};
