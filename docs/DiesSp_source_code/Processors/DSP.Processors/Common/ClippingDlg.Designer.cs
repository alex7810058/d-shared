namespace DSP.Processors.Common
{
  partial class ClippingDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelFilterType;
      System.Windows.Forms.Label labelOrder;
      System.Windows.Forms.Label labelLowFreq;
      System.Windows.Forms.Label labelHighFreq;
      System.Windows.Forms.Label labelSetpointType;
      System.Windows.Forms.Label labelSetpoint;
      System.Windows.Forms.Label labelNorm;
      System.Windows.Forms.Label labelClippingType;
      this.cbFilterType = new System.Windows.Forms.ComboBox();
      this.numOrder = new System.Windows.Forms.NumericUpDown();
      this.numLowFreq = new System.Windows.Forms.NumericUpDown();
      this.numHighFreq = new System.Windows.Forms.NumericUpDown();
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.cbSetpointType = new System.Windows.Forms.ComboBox();
      this.numSetpoint = new System.Windows.Forms.NumericUpDown();
      this.numNorm = new System.Windows.Forms.NumericUpDown();
      this.cbClippingType = new System.Windows.Forms.ComboBox();
      labelFilterType = new System.Windows.Forms.Label();
      labelOrder = new System.Windows.Forms.Label();
      labelLowFreq = new System.Windows.Forms.Label();
      labelHighFreq = new System.Windows.Forms.Label();
      labelSetpointType = new System.Windows.Forms.Label();
      labelSetpoint = new System.Windows.Forms.Label();
      labelNorm = new System.Windows.Forms.Label();
      labelClippingType = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLowFreq)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numHighFreq)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numSetpoint)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numNorm)).BeginInit();
      this.SuspendLayout();
      // 
      // labelFilterType
      // 
      labelFilterType.AutoSize = true;
      labelFilterType.Location = new System.Drawing.Point(35, 45);
      labelFilterType.Name = "labelFilterType";
      labelFilterType.Size = new System.Drawing.Size(75, 13);
      labelFilterType.TabIndex = 2;
      labelFilterType.Text = "Тип фильтра:";
      // 
      // labelOrder
      // 
      labelOrder.AutoSize = true;
      labelOrder.Location = new System.Drawing.Point(93, 73);
      labelOrder.Name = "labelOrder";
      labelOrder.Size = new System.Drawing.Size(100, 13);
      labelOrder.TabIndex = 4;
      labelOrder.Text = "Порядок фильтра:";
      // 
      // labelLowFreq
      // 
      labelLowFreq.AutoSize = true;
      labelLowFreq.Location = new System.Drawing.Point(28, 99);
      labelLowFreq.Name = "labelLowFreq";
      labelLowFreq.Size = new System.Drawing.Size(113, 13);
      labelLowFreq.TabIndex = 6;
      labelLowFreq.Text = "Нижн.частота среза:";
      // 
      // labelHighFreq
      // 
      labelHighFreq.AutoSize = true;
      labelHighFreq.Location = new System.Drawing.Point(32, 127);
      labelHighFreq.Name = "labelHighFreq";
      labelHighFreq.Size = new System.Drawing.Size(109, 13);
      labelHighFreq.TabIndex = 8;
      labelHighFreq.Text = "Верх.частота среза:";
      // 
      // labelSetpointType
      // 
      labelSetpointType.AutoSize = true;
      labelSetpointType.Location = new System.Drawing.Point(38, 153);
      labelSetpointType.Name = "labelSetpointType";
      labelSetpointType.Size = new System.Drawing.Size(72, 13);
      labelSetpointType.TabIndex = 12;
      labelSetpointType.Text = "Тип уставки:";
      // 
      // labelSetpoint
      // 
      labelSetpoint.AutoSize = true;
      labelSetpoint.Location = new System.Drawing.Point(52, 181);
      labelSetpoint.Name = "labelSetpoint";
      labelSetpoint.Size = new System.Drawing.Size(101, 13);
      labelSetpoint.TabIndex = 14;
      labelSetpoint.Text = "Значение уставки:";
      // 
      // labelNorm
      // 
      labelNorm.AutoSize = true;
      labelNorm.Location = new System.Drawing.Point(9, 208);
      labelNorm.Name = "labelNorm";
      labelNorm.Size = new System.Drawing.Size(144, 13);
      labelNorm.TabIndex = 18;
      labelNorm.Text = "Нормирующий множитель:";
      // 
      // labelClippingType
      // 
      labelClippingType.AutoSize = true;
      labelClippingType.Location = new System.Drawing.Point(24, 19);
      labelClippingType.Name = "labelClippingType";
      labelClippingType.Size = new System.Drawing.Size(87, 13);
      labelClippingType.TabIndex = 20;
      labelClippingType.Text = "Тип параметра:";
      // 
      // cbFilterType
      // 
      this.cbFilterType.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbFilterType.Font = new System.Drawing.Font("Microsoft Sans Serif", 8.25F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
      this.cbFilterType.FormattingEnabled = true;
      this.cbFilterType.Location = new System.Drawing.Point(122, 42);
      this.cbFilterType.Name = "cbFilterType";
      this.cbFilterType.Size = new System.Drawing.Size(125, 21);
      this.cbFilterType.TabIndex = 3;
      // 
      // numOrder
      // 
      this.numOrder.Location = new System.Drawing.Point(201, 70);
      this.numOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numOrder.Name = "numOrder";
      this.numOrder.Size = new System.Drawing.Size(46, 20);
      this.numOrder.TabIndex = 5;
      this.numOrder.Value = new decimal(new int[] {
            3,
            0,
            0,
            0});
      // 
      // numLowFreq
      // 
      this.numLowFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numLowFreq.Location = new System.Drawing.Point(155, 96);
      this.numLowFreq.Maximum = new decimal(new int[] {
            1000000,
            0,
            0,
            0});
      this.numLowFreq.Name = "numLowFreq";
      this.numLowFreq.Size = new System.Drawing.Size(92, 20);
      this.numLowFreq.TabIndex = 7;
      this.numLowFreq.ThousandsSeparator = true;
      this.numLowFreq.Value = new decimal(new int[] {
            5000,
            0,
            0,
            0});
      // 
      // numHighFreq
      // 
      this.numHighFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numHighFreq.Location = new System.Drawing.Point(155, 123);
      this.numHighFreq.Maximum = new decimal(new int[] {
            1000000,
            0,
            0,
            0});
      this.numHighFreq.Name = "numHighFreq";
      this.numHighFreq.Size = new System.Drawing.Size(92, 20);
      this.numHighFreq.TabIndex = 9;
      this.numHighFreq.ThousandsSeparator = true;
      this.numHighFreq.Value = new decimal(new int[] {
            10000,
            0,
            0,
            0});
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 230);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 17;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 230);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 16;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // cbSetpointType
      // 
      this.cbSetpointType.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbSetpointType.Font = new System.Drawing.Font("Microsoft Sans Serif", 8.25F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
      this.cbSetpointType.FormattingEnabled = true;
      this.cbSetpointType.Location = new System.Drawing.Point(121, 150);
      this.cbSetpointType.Name = "cbSetpointType";
      this.cbSetpointType.Size = new System.Drawing.Size(125, 21);
      this.cbSetpointType.TabIndex = 13;
      // 
      // numSetpoint
      // 
      this.numSetpoint.DecimalPlaces = 4;
      this.numSetpoint.Increment = new decimal(new int[] {
            1,
            0,
            0,
            65536});
      this.numSetpoint.Location = new System.Drawing.Point(167, 178);
      this.numSetpoint.Maximum = new decimal(new int[] {
            1000000000,
            0,
            0,
            0});
      this.numSetpoint.Name = "numSetpoint";
      this.numSetpoint.Size = new System.Drawing.Size(79, 20);
      this.numSetpoint.TabIndex = 15;
      this.numSetpoint.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numNorm
      // 
      this.numNorm.DecimalPlaces = 4;
      this.numNorm.Increment = new decimal(new int[] {
            1,
            0,
            0,
            65536});
      this.numNorm.Location = new System.Drawing.Point(167, 205);
      this.numNorm.Maximum = new decimal(new int[] {
            1000000000,
            0,
            0,
            0});
      this.numNorm.Name = "numNorm";
      this.numNorm.Size = new System.Drawing.Size(79, 20);
      this.numNorm.TabIndex = 19;
      this.numNorm.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // cbClippingType
      // 
      this.cbClippingType.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbClippingType.FormattingEnabled = true;
      this.cbClippingType.Location = new System.Drawing.Point(122, 15);
      this.cbClippingType.Name = "cbClippingType";
      this.cbClippingType.Size = new System.Drawing.Size(125, 21);
      this.cbClippingType.TabIndex = 21;
      // 
      // ClippingDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 268);
      this.Controls.Add(this.cbClippingType);
      this.Controls.Add(labelClippingType);
      this.Controls.Add(labelNorm);
      this.Controls.Add(this.numNorm);
      this.Controls.Add(labelSetpointType);
      this.Controls.Add(this.cbSetpointType);
      this.Controls.Add(labelSetpoint);
      this.Controls.Add(this.numSetpoint);
      this.Controls.Add(labelFilterType);
      this.Controls.Add(this.cbFilterType);
      this.Controls.Add(labelOrder);
      this.Controls.Add(this.numOrder);
      this.Controls.Add(labelLowFreq);
      this.Controls.Add(this.numLowFreq);
      this.Controls.Add(labelHighFreq);
      this.Controls.Add(this.numHighFreq);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "ClippingDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Клиппирование";
      this.Load += new System.EventHandler(this.ClippingDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLowFreq)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numHighFreq)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numSetpoint)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numNorm)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.ComboBox cbFilterType;
    private System.Windows.Forms.NumericUpDown numOrder;
    private System.Windows.Forms.NumericUpDown numLowFreq;
    private System.Windows.Forms.NumericUpDown numHighFreq;
    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.ComboBox cbSetpointType;
    private System.Windows.Forms.NumericUpDown numSetpoint;
    private System.Windows.Forms.NumericUpDown numNorm;
    private System.Windows.Forms.ComboBox cbClippingType;
  }
}