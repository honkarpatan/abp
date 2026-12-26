export interface XmlFileTab {
  id: string;
  name: string;
  content: string;
  updatedAt: number;
}

export interface PresetDefinition {
  id: string;
  label: string;
  fileName: string;
  description: string;
  content?: string;
  fetchUrl?: string;
}

export const PRESET_CONSTRAINT_FLOW = `<?xml version="1.0" encoding="utf-8"?>
<androidx.constraintlayout.widget.ConstraintLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#F5F7FA"
    android:padding="16dp">

    <TextView
        android:id="@+id/title"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:text="Constraint Chains &amp; Flow"
        android:textSize="20sp"
        android:textStyle="bold"
        android:textColor="#111827"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <TextView
        android:id="@+id/chip_a"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Chains"
        android:textColor="#FFFFFF"
        android:background="#2563EB"
        android:padding="10dp" />

    <TextView
        android:id="@+id/chip_b"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Barriers"
        android:textColor="#FFFFFF"
        android:background="#0F766E"
        android:padding="10dp" />

    <TextView
        android:id="@+id/chip_c"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Guidelines"
        android:textColor="#FFFFFF"
        android:background="#7C3AED"
        android:padding="10dp" />

    <TextView
        android:id="@+id/chip_d"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Flow Wrap"
        android:textColor="#FFFFFF"
        android:background="#DB2777"
        android:padding="10dp" />

    <androidx.constraintlayout.helper.widget.Flow
        android:id="@+id/chip_flow"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_marginTop="14dp"
        app:constraint_referenced_ids="chip_a,chip_b,chip_c,chip_d"
        app:flow_wrapMode="chain"
        app:flow_horizontalStyle="packed"
        app:flow_horizontalGap="8dp"
        app:flow_verticalGap="8dp"
        app:layout_constraintTop_toBottomOf="@id/title"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

    <Button
        android:id="@+id/btn_left"
        android:layout_width="0dp"
        android:layout_height="44dp"
        android:layout_marginTop="20dp"
        android:layout_marginEnd="6dp"
        android:text="CANCEL"
        android:textColor="#1F2937"
        android:background="#E5E7EB"
        app:layout_constraintTop_toBottomOf="@id/chip_flow"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toStartOf="@id/btn_right"
        app:layout_constraintHorizontal_weight="1" />

    <Button
        android:id="@+id/btn_right"
        android:layout_width="0dp"
        android:layout_height="44dp"
        android:layout_marginTop="20dp"
        android:layout_marginStart="6dp"
        android:text="APPLY"
        android:textColor="#FFFFFF"
        android:background="#2563EB"
        app:layout_constraintTop_toBottomOf="@id/chip_flow"
        app:layout_constraintStart_toEndOf="@id/btn_left"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintHorizontal_weight="2" />

    <include
        layout="@layout/linked_card"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_marginTop="20dp"
        app:layout_constraintTop_toBottomOf="@id/btn_left"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintEnd_toEndOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>
`;

export const PRESET_LINKED_CARD = `<?xml version="1.0" encoding="utf-8"?>
<androidx.cardview.widget.CardView
    xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:id="@+id/included_card"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    app:cardCornerRadius="12dp"
    app:cardElevation="3dp"
    app:cardBackgroundColor="#FFFFFF">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="14dp">

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Linked @layout/linked_card"
            android:textStyle="bold"
            android:textSize="14sp"
            android:textColor="#111827" />

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="4dp"
            android:text="Edit linked_card.xml in its own tab — any parent using &lt;include layout=&quot;@layout/linked_card&quot;/&gt; updates live."
            android:textSize="12sp"
            android:textColor="#4B5563" />

    </LinearLayout>
</androidx.cardview.widget.CardView>
`;

export const PRESET_GRID_SPANS = `<?xml version="1.0" encoding="utf-8"?>
<ScrollView
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#0F172A">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="16dp">

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Uneven GridLayout (0dp + fill)"
            android:textSize="18sp"
            android:textStyle="bold"
            android:textColor="#F8FAFC"
            android:layout_marginBottom="12dp" />

        <GridLayout
            android:id="@+id/demo_grid"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:columnCount="3"
            android:rowCount="3">

            <TextView
                android:id="@+id/g_span2"
                android:layout_width="0dp"
                android:layout_height="72dp"
                android:layout_columnSpan="2"
                android:layout_gravity="fill_horizontal"
                android:layout_margin="4dp"
                android:background="#2563EB"
                android:gravity="center"
                android:text="SPAN 2 COLUMNS"
                android:textColor="#FFFFFF"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/g_tall"
                android:layout_width="0dp"
                android:layout_height="0dp"
                android:layout_rowSpan="2"
                android:layout_gravity="fill"
                android:layout_margin="4dp"
                android:background="#0F766E"
                android:gravity="center"
                android:text="ROW\nSPAN\n2"
                android:textColor="#FFFFFF"
                android:textStyle="bold" />

            <TextView
                android:layout_width="0dp"
                android:layout_height="72dp"
                android:layout_gravity="fill_horizontal"
                android:layout_margin="4dp"
                android:background="#334155"
                android:gravity="center"
                android:text="B1"
                android:textColor="#E2E8F0" />

            <TextView
                android:layout_width="0dp"
                android:layout_height="72dp"
                android:layout_gravity="fill_horizontal"
                android:layout_margin="4dp"
                android:background="#334155"
                android:gravity="center"
                android:text="B2"
                android:textColor="#E2E8F0" />

            <TextView
                android:layout_width="0dp"
                android:layout_height="64dp"
                android:layout_columnSpan="3"
                android:layout_gravity="fill_horizontal"
                android:layout_margin="4dp"
                android:background="#7C3AED"
                android:gravity="center"
                android:text="FULL WIDTH FOOTER"
                android:textColor="#FFFFFF"
                android:textStyle="bold" />
        </GridLayout>
    </LinearLayout>
</ScrollView>
`;

export const PRESET_LOGIN = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:padding="24dp"
    android:background="#FFFFFF">

    <TextView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Sign in"
        android:textSize="26sp"
        android:textStyle="bold"
        android:textColor="#0F172A" />

    <TextView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:layout_marginBottom="20dp"
        android:text="Continue to your workspace"
        android:textSize="14sp"
        android:textColor="#64748B" />

    <EditText
        android:id="@+id/input_email"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Email address"
        android:inputType="textEmailAddress"
        android:padding="12dp"
        android:background="#F1F5F9"
        android:textColor="#0F172A" />

    <EditText
        android:id="@+id/input_password"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="12dp"
        android:hint="Password"
        android:inputType="textPassword"
        android:padding="12dp"
        android:background="#F1F5F9"
        android:textColor="#0F172A" />

    <CheckBox
        android:id="@+id/remember_me"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:text="Keep me signed in"
        android:textColor="#334155" />

    <Button
        android:id="@+id/btn_signin"
        android:layout_width="match_parent"
        android:layout_height="48dp"
        android:layout_marginTop="18dp"
        android:text="SIGN IN"
        android:textColor="#FFFFFF"
        android:background="#2563EB" />
</LinearLayout>
`;

export const STARTER_BLANK_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp"
    android:background="#FFFFFF">

    <TextView
        android:id="@+id/hello_title"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Paste your Android XML here"
        android:textSize="18sp"
        android:textStyle="bold"
        android:textColor="#111827" />

</LinearLayout>
`;

export const PRESETS: PresetDefinition[] = [
  {
    id: 'layout-lab-02',
    label: 'Layout Lab Test 02',
    fileName: 'layout_lab_02.xml',
    description: 'Uploaded stress test (xml-1 / xml-2)',
    fetchUrl: '/sample-layout-lab.xml',
  },
  {
    id: 'constraint-flow',
    label: 'Constraint Chains & Flow',
    fileName: 'constraint_flow.xml',
    description: 'Flow wrap + weighted chain + @layout include',
    content: PRESET_CONSTRAINT_FLOW,
  },
  {
    id: 'grid-spans',
    label: 'GridLayout Spans',
    fileName: 'grid_spans.xml',
    description: '0dp + fill colSpan / rowSpan grid',
    content: PRESET_GRID_SPANS,
  },
  {
    id: 'login-form',
    label: 'Login Form',
    fileName: 'activity_login.xml',
    description: 'EditText password toggle + CheckBox',
    content: PRESET_LOGIN,
  },
];
